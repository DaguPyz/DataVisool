<!-- Licensed under the DataVisool License. See the LICENSE file distributed with this software. -->
# ThreeModel 组件说明

## 组件标识

```json
{
  "componentType": "ThreeModel",
  "componentName": "3D 模型查看器"
}
```

## 组件选择

```json
{
  "componentType": "ThreeModel",
  "componentName": "3D 模型查看器",
  "description": "展示资源库或指定 URL 的 GLB、GLTF、FBX、OBJ 模型，支持鼠标和触摸查看、自动旋转、动画播放与灯光配置。用 search_3d_models 查找模型资源。",
  "nativeCapabilities": "单个三维场景的查看和展示配置，不编辑模型结构或源文件。",
  "selectable": true
}
```

## 完整规格

### 数据要求

该组件不支持通过 `dataPatch` 修改数据。

模型地址和格式在 `style.source` 中。创建使用 `config.style`，修改使用 `stylePatch.style`。不传 `config.data`。

### 配置字段

```json
{
  "style": {
    "source": {
      "url": "string，资源库返回的入口地址或用户指定的模型 URL",
      "format": "glb | gltf | fbx | obj，小写"
    },
    "scene": {
      "background": {
        "type": "transparent | color | sky | environment",
        "value": "color，纯色背景的颜色"
      },
      "environment": {
        "preset": "city | park | lobby | studio | night | forest | sunset",
        "blur": "number，环境背景模糊程度，0 到 1"
      }
    },
    "camera": {
      "position": "[x, y, z]，相机位置",
      "target": "[x, y, z]，相机看向的目标点",
      "fov": "number，垂直视场角，10 到 100 度",
      "controls": {
        "enable": "boolean，启用相机控制器",
        "interactive": "boolean，允许鼠标和触摸旋转、缩放、平移",
        "autoRotate": "boolean，自动环绕模型",
        "autoRotateSpeed": "number，自动旋转速度，0 到 20",
        "enableDamping": "boolean，启用手动操作的惯性阻尼"
      }
    },
    "lights": {
      "ambient": {"intensity": "number，环境光强度，0 到 5", "color": "color，环境光颜色"},
      "directional": {"intensity": "number，主光强度，0 到 10", "color": "color，主光颜色", "position": "[x, y, z]，主光位置"}
    },
    "display": {
      "mode": "standard 原材质 | wireframe 线框 | clay 白模",
      "scale": "number，模型显示比例，最小 0.01",
      "autoCenter": "boolean，自动居中"
    },
    "animation": {
      "enabled": "boolean，播放模型自带动画",
      "speed": "number，动画播放速度，0 到 10"
    }
  }
}
```

### 校验规则

```json
{
  "schemaVersion": "component-style-doc/v1",
  "componentType": "ThreeModel",
  "forbiddenFunctionConfig": true,
  "allowedStylePaths": [
    {"path": "style.source.url", "type": "string"},
    {"path": "style.source.format", "type": "string", "enumValues": ["glb", "gltf", "fbx", "obj"]},
    {"path": "style.scene.background.type", "type": "string", "enumValues": ["transparent", "color", "sky", "environment"]},
    {"path": "style.scene.background.value", "type": "color"},
    {"path": "style.scene.environment.preset", "type": "string", "enumValues": ["city", "park", "lobby", "studio", "night", "forest", "sunset"]},
    {"path": "style.scene.environment.blur", "type": "number", "min": 0, "max": 1},
    {"path": "style.camera.position", "type": "numberArray", "minItems": 3, "maxItems": 3},
    {"path": "style.camera.target", "type": "numberArray", "minItems": 3, "maxItems": 3},
    {"path": "style.camera.fov", "type": "number", "min": 10, "max": 100},
    {"path": "style.camera.controls.enable", "type": "boolean"},
    {"path": "style.camera.controls.interactive", "type": "boolean"},
    {"path": "style.camera.controls.autoRotate", "type": "boolean"},
    {"path": "style.camera.controls.autoRotateSpeed", "type": "number", "min": 0, "max": 20},
    {"path": "style.camera.controls.enableDamping", "type": "boolean"},
    {"path": "style.lights.ambient.intensity", "type": "number", "min": 0, "max": 5},
    {"path": "style.lights.ambient.color", "type": "color"},
    {"path": "style.lights.directional.intensity", "type": "number", "min": 0, "max": 10},
    {"path": "style.lights.directional.color", "type": "color"},
    {"path": "style.lights.directional.position", "type": "numberArray", "minItems": 3, "maxItems": 3},
    {"path": "style.display.mode", "type": "string", "enumValues": ["standard", "wireframe", "clay"]},
    {"path": "style.display.scale", "type": "number", "min": 0.01},
    {"path": "style.display.autoCenter", "type": "boolean"},
    {"path": "style.animation.enabled", "type": "boolean"},
    {"path": "style.animation.speed", "type": "number", "min": 0, "max": 10}
  ]
}
```

### 限制与校验

**模型来源**

- 指定资源库模型时先用 search_3d_models 按名称查找，将对应的 url 和 format 一起填入 source。压缩包使用返回的包内入口文件。没有匹配项、重名无法区分或工具不可用时，请用户指定模型或提供地址，不得编造地址。
- 指定外部 URL 时保留完整地址，按文件扩展名或用户说明选择格式。仅在要求更换模型时修改已有组件的 source。示例中的鹦鹉是组件默认示例，不能替代用户指定的资源。

**查看与交互**

- 仅配置查看器，不能编辑、上传、覆盖或删除模型文件，不能修改模型网格、骨骼和部件。
- 相机位置、目标点和主光位置各为三个有限数字。需要固定初始视角时同时指定不同的 position 和 target，缺少其一会自动取景。画布中的位置和尺寸使用图层字段。
- 相机控制器开启时，interactive 和 autoRotate 可分别设置。animation 控制模型自带动画，模型没有动画时不产生动作。

**示例**

```json
{
  "componentType": "ThreeModel",
  "config": {
    "style": {
      "source": {"url": "https://threejs.org/examples/models/gltf/Parrot.glb", "format": "glb"},
      "scene": {"background": {"type": "transparent"}},
      "camera": {"controls": {"interactive": true, "autoRotate": true, "autoRotateSpeed": 1}},
      "display": {"mode": "standard", "autoCenter": true},
      "animation": {"enabled": true, "speed": 1}
    }
  }
}
```
