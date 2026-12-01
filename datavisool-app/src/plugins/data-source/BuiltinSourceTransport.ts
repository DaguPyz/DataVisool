/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {
  APIConfig,
  ICommonApi,
  IGlobalVariableDataConfigType,
  IMQTTConfig,
  IWebSocketConfig,
} from "@datavisool/sdk/types";
import type {WebDatabaseConfig} from "@/types/WebDataSourceTypes.ts";
import type {DataSourceRuntimeContext} from "@datavisool/sdk/plugin/contracts/dataSources";
import {prepareVariableConfig, variableExpressions} from "./sourceVariables.ts";
import mqtt, { IClientOptions, MqttClient } from "mqtt";
import {ObjectUtil} from "@datavisool/sdk";
import DataUtil from "@/util/DataUtil.ts";
import {requestExternalData} from '@/util/requestExternalData.ts';
import {parseMqttTopics} from "@/util/MqttTopics.ts";

export class BuiltinSourceTransport {
  private interval: NodeJS.Timeout | null = null;
  private webSocket: WebSocket | null = null;
  private webSocketReconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private webSocketGeneration = 0;
  private mqttClient: MqttClient | null = null;
  constructor(private readonly context: DataSourceRuntimeContext) {}

  private get dataAccess() {
    const access = this.context.dataAccess;
    if (!access) throw new Error('当前项目未提供组件数据访问能力');
    return access;
  }

  dispose = (): void => {
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
    if (this.webSocketReconnectTimeout !== null)
      clearTimeout(this.webSocketReconnectTimeout);
    this.webSocketReconnectTimeout = null;

    const socket = this.webSocket;
    this.webSocket = null;
    this.webSocketGeneration += 1;
    socket?.close();

    const client = this.mqttClient;
    this.mqttClient = null;
    client?.end();
  };

  private doHttpRequest = (
    url: string,
    method: string,
    headers: any,
    params: any,
    filter: string
  ) => {
    Promise.all([
      DataUtil.resolveHeaders(headers),
      DataUtil.resolveParams(params),
    ]).then(([resolvedHeaders, resolvedParams]) => {
      if (!this.context.isActive()) return;
      return requestExternalData(
        url!,
        method!,
        resolvedHeaders,
        resolvedParams
      ).then(async (res) => {
        if (!this.context.isActive()) return;
        if (res != null) {
          res = await DataUtil.applyFilterAsync(res, filter);
          if (!this.context.isActive()) return;
          //当且仅当result不等于null也不等于undefined时候更新数据
          if (res != null) this.context.publish(res);
        } else {
          this.context.fail();
        }
      });
    }).catch(() => { if (this.context.isActive()) this.context.fail(); });
  };

  public doApi = (
    config: APIConfig,
  ) => {
    config = prepareVariableConfig(config, ['url', 'filter'], ['params', 'headers'], this.context.readVariableByKey, this.context.reportMissingVariable);
    const {
      url = "",
      method = "get",
      params = {},
      headers = {},
      frequency = 5,
      filter = "",
      autoFlush = false,
    } = config;
    this.doHttpRequest(url, method, headers, params, filter);
    if (!this.context.singleTrigger && autoFlush) {
      if (this.interval) clearInterval(this.interval);
      this.interval = setInterval(
        () =>
          this.doHttpRequest(
            url,
            method,
            headers,
            params,
            filter
          ),
        frequency * 1000
      );
    }
  };

  public doCommonApi = async (
    commonApi: ICommonApi,
  ) => {
    const {frequency = 5, autoFlush = false, filter = ""} = commonApi;
    try {
      const response = await this.dataAccess.getCommonApi(commonApi.commonApiId);
      if (!this.context.isActive()) return;
      if (response == null) {
        this.context.fail();
        return;
      }
      const {url = "", method = "get", params = "{}", headers = "{}"} =
        prepareVariableConfig(response, ['filter'], [], this.context.readVariableByKey, this.context.reportMissingVariable);
      const request = () => this.doHttpRequest(url, method, headers, params, filter);
      request();
      if (!this.context.singleTrigger && autoFlush) this.interval = setInterval(request, frequency * 1000);
    } catch (error) {
      if (!this.context.isActive()) return;
      console.error("公共接口配置加载失败", error);
      this.context.fail();
    }
  };

  public doDatabase = (
    config: WebDatabaseConfig,
  ) => {
    const releaseConfig = config;
    config = prepareVariableConfig(config, ['sql', 'filter'], [], this.context.readVariableByKey, this.context.reportMissingVariable);
    const { sql, targetDb, filter, frequency, autoFlush } = config;
    const request = async () => {
      if (!this.context.isActive() || !sql) return;
      try {
        const result = await this.dataAccess.executeDatabase({
          targetDb, sql, runtimeDataSourceId: releaseConfig.runtimeDataSourceId,
          readVariables: () => this.readSqlVariables(releaseConfig.sql),
        });
        if (!this.context.isActive()) return;
        if (result == null) {
          this.context.fail();
          return;
        }
        const filtered = await DataUtil.applyFilterAsync(result, filter);
        if (this.context.isActive() && filtered != null) this.context.publish(filtered);
      } catch (error) {
        if (!this.context.isActive()) return;
        console.error("数据库数据加载失败", error);
        this.context.fail();
      }
    };

    request();
    if (!this.context.singleTrigger && autoFlush) {
      if (this.interval) clearInterval(this.interval);
      this.interval = setInterval(() => request(), (frequency || 5) * 1000);
    }
  };

  private readSqlVariables = (sql?: string): Record<string, unknown> => {
    const found = variableExpressions(sql ?? '').flatMap(key => {
      const variable = this.context.readVariableByKey(key);
      return variable ? [[key, variable.value] as const] : [];
    });
    return Object.fromEntries(found);
  };

  public doGlobalVariableData = async (config: IGlobalVariableDataConfigType) => {
    const {gvId, filter} = config;
    if (!this.context.isActive()) return;
    const variable = this.context.readVariableById(gvId ?? '');
    if (!variable) {
      this.context.fail();
      return;
    }
    try {
      const value = await DataUtil.applyFilterAsync(variable.value, filter);
      if (this.context.isActive() && value != null) this.context.publish(value);
    } catch (error) {
      console.error("全局变量数据更新失败:", error, config, filter);
    }
  };

  /**
   * 请求WebSocket链接，并传输数据
   * @param config
   */
  public doWebSocket = (config: IWebSocketConfig) => {
    const connect = () => {
      if (!this.context.isActive()) return;
      if (this.webSocketReconnectTimeout !== null)
        clearTimeout(this.webSocketReconnectTimeout);
      this.webSocketReconnectTimeout = null;

      const previousSocket = this.webSocket;
      this.webSocket = null;
      this.webSocketGeneration += 1;
      previousSocket?.close();
      const connectionVersion = ++this.webSocketGeneration;
      const {url, filter, protocols} = config;
      const protocolsArr = protocols && protocols.length > 0
        ? protocols.split(',').map(item => item.trim())
        : [];
      let socket: WebSocket;
      try {
        socket = new WebSocket(url!, protocolsArr);
      } catch (error) {
        console.error('WebSocket连接错误', error);
        this.context.fail();
        return;
      }
      this.webSocket = socket;
      let failed = false;
      const isCurrentSocket = () =>
        !failed && this.context.isActive() &&
        this.webSocket === socket && this.webSocketGeneration === connectionVersion;
      const scheduleReconnect = () => {
        if (!this.context.isActive() || this.webSocketReconnectTimeout !== null)
          return;
        this.webSocketReconnectTimeout = setTimeout(() => {
          this.webSocketReconnectTimeout = null;
          connect();
        }, 3000);
      };
      const reportConnectionFailure = (event?: Event) => {
        if (!isCurrentSocket()) return;
        failed = true;
        if (event) console.error('WebSocket连接错误', event);
        scheduleReconnect();
        this.context.fail();
      };

      socket.onmessage = async (event) => {
        if (!isCurrentSocket()) return;
        let data = event.data;
        data = await DataUtil.applyFilterAsync(data, filter);
        if (!isCurrentSocket()) return;
        if (data != null) this.context.publish(data);
      };
      socket.onerror = (event) => reportConnectionFailure(event);
      socket.onclose = () => reportConnectionFailure();
    };

    connect();
  };

  /**
   * 请求mqtt服务器，并传输数据
   * @param config
   */
  public doMqtt = (config: IMQTTConfig) => {
    if (this.mqttClient) this.mqttClient.end();
    const {
      host,
      path = "/mqtt",
      port,
      topics,
      qos = 0,
      filter,
      ...rest
    } = config;
    if (!host || !port || !topics) {
      console.error("请填写完整的MQTT链接地址、端口和主题");
      if (this.context.isActive()) this.context.fail();
      return;
    }
    const client = mqtt.connect(
      `${host}:${port}${path}`,
      ObjectUtil.removeEmptyKeys(rest) as IClientOptions
    );
    this.mqttClient = client;
    if (client) {
      client.on("error", (error) => {
        if (!this.context.isActive() || this.mqttClient !== client) return;
        console.error("MQTT连接失败", error);
        this.context.fail();
      });
      client.subscribe(
        parseMqttTopics(topics),
        { qos },
        (err) => {
          if (!this.context.isActive() || this.mqttClient !== client)
            return;
          if (err) {
            console.warn("无法订阅mqtt服务器: " + err.message);
            this.context.fail();
          } else {
            client.on("message", async (topic, message) => {
              try {
                if (
                  !this.context.isActive() ||
                  this.mqttClient !== client
                )
                  return;
                let data: any = {
                  topic,
                  message: message.toString(),
                };
                data = await DataUtil.applyFilterAsync(data, filter);
                if (
                  !this.context.isActive() ||
                  this.mqttClient !== client
                )
                  return;
                if (data != null)
                  this.context.publish(data);
              } catch (e) {
                console.error(`mqtt数据更新失败: `, e, config, filter);
              }
            });
          }
        }
      );
    }
  };
}
