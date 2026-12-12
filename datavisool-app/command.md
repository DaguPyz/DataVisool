<!-- Licensed under the DataVisool License. See the LICENSE file distributed with this software. -->
## 构建发布包

在仓库根目录先预览构建计划，再按需构建。统一入口可生成常规 ZIP 以及 amd64、arm64 两种 Docker app 发布包。Docker 构建需要 Buildx。选项和产物目录见[构建说明](../script/build/README.md)。

```shell
node script/build/build-all.mjs --dry-run
node script/build/build-all.mjs
```

## 辅助工具

```ts
// 快速渲染当前图层链表结构关系
window.renderLinks = () => {
    const links = Object.values(window.DATAVISOOL_ENV.currentManager.layerManager.layerConfigs).map(i => {
        const layers = window.DATAVISOOL_ENV.currentManager.layerManager.layerConfigs;
        return {id: i.id, name: i.name, pid: layers[i.pid]?.name, prev: layers[i.prev]?.name, next: layers[i.next]?.name}
    })
    console.log(links)
}
```
