package com.zsq.model;

import dev.langchain4j.exception.HttpException;
import dev.langchain4j.exception.TimeoutException;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.net.http.HttpTimeoutException;
import java.nio.channels.UnresolvedAddressException;
import javax.net.ssl.SSLException;

/** 只传递已知的失败原因和状态码。厂商原文、地址和请求头都可能含有密钥。 */
public record ModelListFailure(String reason, Integer httpStatus) {
    public static ModelListFailure from(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof HttpException http) {
                String reason = switch (http.statusCode()) {
                    case 401 -> "厂商认证失败，请检查 API Key";
                    case 403 -> "厂商拒绝访问型号列表";
                    case 404, 405 -> "找不到型号列表接口，请检查接入地址";
                    case 408, 504 -> "获取型号列表超时";
                    case 429 -> "厂商限制了请求，请稍后重试";
                    default -> "获取型号列表失败";
                };
                return new ModelListFailure(reason, http.statusCode());
            }
            if (cause instanceof TimeoutException || cause instanceof HttpTimeoutException
                    || cause instanceof SocketTimeoutException)
                return new ModelListFailure("获取型号列表超时", null);
            if (cause instanceof SSLException)
                return new ModelListFailure("与厂商建立安全连接失败", null);
            if (cause instanceof ConnectException || cause instanceof UnknownHostException
                    || cause instanceof UnresolvedAddressException)
                return new ModelListFailure("无法连接厂商，请检查网络或接入地址", null);
        }
        return new ModelListFailure("获取型号列表失败", null);
    }
}
