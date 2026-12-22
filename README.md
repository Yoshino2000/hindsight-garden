<p align="center"><img src="icon.png" width="96" alt="时光花园"></p>
<h1 align="center">时光花园</h1>
<p align="center">简体中文 · <a href="README.en.md">English</a></p>

这是我给 [Backglance](https://github.com/Tomotsugu-dev/Backglance)（原名 Hindsight）写的第三方插件。可以拿平时在电脑上看书、写代码的时间，在像素小院里种花。

<p align="center"><img src="docs/media/time-garden.zh-CN.webp" width="760" alt="时光花园：Backglance 插件，用上机时间种花"></p>

## 怎么种花

点「种花」，挑一种花，填好「多久开花」。在「计时范围」里选分类、应用或网站，点「种下」。

比如选了「阅读」这个分类，用这个分类里的应用或网站时花就长，切到分类外就停了。

时间够了，花就开了，自动种进院子里。花有大、中、小三种，大小看「多久开花」填了多少分钟。

## 院子里有什么

所有花的生长时间加起来算。

| 累计时长 | 5 小时 | 20 小时 | 50 小时 | 100 小时 | 200 小时 |
| --- | --- | --- | --- | --- | --- |
| 院子里多了 | 池塘 | 小屋 | 灯 | 大树 | 猫 |

![有池塘、小屋、灯、大树和猫的院子](docs/screenshots/wide.jpg)

「配色」选「深色」时，院子里是晚上，灯会亮。

![晚上亮着灯的院子](docs/screenshots/night.jpg)

开过 1 朵花就能在「院子景色」里选「雨天」，10 朵能选「傍晚」。想选「樱花」，8 种花都得开过。

![雨天、傍晚和樱花](docs/screenshots/weather.jpg)

## 其他功能

8 种花各有一个稀有色，大概 20 朵里出 1 朵。「相册」可以按周翻。「奖牌」一共 52 枚。

种花时常用的设置可以「存成方案」。「切走太久扣时间」默认关着。

灵动岛上能看还差多久，也能暂停。Windows 上得用 Backglance 0.11.1 或更新的版本。界面有中文、英文、日文。

| 种花 | 相册 | 奖牌 |
| --- | --- | --- |
| ![种花](docs/screenshots/plant.jpg) | ![相册](docs/screenshots/album.jpg) | ![奖牌](docs/screenshots/goals.jpg) |

## 安装

- Backglance 0.10.2 及以上，去「设置 → 插件」里找「时光花园」。
- 0.10.0 及以上也可以去[发布页](https://github.com/Yoshino2000/hindsight-garden/releases)下载 zip，选「从文件安装」。

老用户直接升级就行，花、相册、奖牌都在。

## 要注意的

插件会读应用名、网站域名和分类。窗口标题也会一起传过来，但不会保存。看书的时候走没走神，这个我就没法判断了。

插件不联网，数据都在自己电脑上。卸载时选了删除数据，院子也就没了。

图是用 AI 画的，[这里写了怎么画的](docs/artwork.md)。碰到 Bug 可以[提个 Issue](https://github.com/Yoshino2000/hindsight-garden/issues)。

[详细说明](docs/usage.zh-CN.md) · [开发](docs/development.md) · [测过什么](docs/verification.md) · [MIT 许可](LICENSE)，作者 Yoshino2000
