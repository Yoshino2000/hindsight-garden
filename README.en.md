<p align="center"><img src="icon.png" width="96" alt="Time Garden"></p>
<h1 align="center">Time Garden</h1>
<p align="center"><a href="README.md">简体中文</a> · English</p>

I wrote this third-party plugin for [Backglance](https://github.com/Tomotsugu-dev/Backglance) (formerly Hindsight). You can use the time you spend reading or coding on your computer to grow flowers in a little pixel art yard.

<p align="center"><img src="docs/media/time-garden.en.webp" width="760" alt="Time Garden: a Backglance plugin that grows flowers with your computer time"></p>

## How to grow flowers

Click **Plant a flower**, pick a flower, and set **Time to bloom**. Under **What counts**, choose a category, an app, or a website. Then click **Plant**.

For example, if you pick the reading category, your flower grows while you use any app or website in that category. It stops when you switch to something outside the category.

Once you've put in enough time, the flower blooms and moves into your yard automatically. Flowers come in three sizes: small, medium, and large. The size depends on how many minutes you set for **Time to bloom**.

## What appears in your yard

Growing time adds up across all your flowers.

| **Total growing time** | 5 hours | 20 hours | 50 hours | 100 hours | 200 hours |
| --- | --- | --- | --- | --- | --- |
| New in your yard | **Pond** | **Shed** | **Lamp** | **Tree** | **Cat** |

![A yard with a pond, a shed, a lamp, a big tree, and a cat](docs/screenshots/wide.jpg)

When **Color theme** is set to **Dark**, it's nighttime in the yard and the lamp lights up.

![The yard at night with the lamp on](docs/screenshots/night.jpg)

Under **Yard scenery**, you can choose **Rainy** after 1 flower blooms and **Evening** after 10. For **Cherry blossoms**, you'll need to get all 8 kinds of flowers to bloom.

![Rainy, Evening, and Cherry blossoms](docs/screenshots/weather.jpg)

## Other features

Each of the 8 kinds of flowers has its own rare color. About 1 in 20 flowers bloom in rare colors. You can browse your **Album** by week. There are 52 badges to earn.

Use **Save as plan** to keep planting settings you use often. **Time penalty when away** is off by default.

You can see how much time is left and pause growth on the island. On Windows, the island requires Backglance 0.11.1 or later. The interface is available in Chinese, English, and Japanese.

| **Plant a flower** | **Album** | **Badges** |
| --- | --- | --- |
| ![Plant a flower](docs/screenshots/plant.jpg) | ![Album](docs/screenshots/album.jpg) | ![Badges](docs/screenshots/goals.jpg) |

## Installation

- On Backglance 0.10.2 or later, find **Time Garden** under **Settings → Plugins**.
- On Backglance 0.10.0 or later, you can also download the ZIP from the [releases page](https://github.com/Yoshino2000/hindsight-garden/releases) and choose **Install from file**.

If you already use Time Garden, go ahead and update. You'll keep your flowers, album, and badges.

## Privacy and data

The plugin reads app names, website domains, and categories. It also receives window titles but doesn't save them. I can't tell if your mind wanders while you're reading.

The plugin doesn't connect to the internet. All your data stays on your computer. If you choose to delete your data when you uninstall the plugin, you'll lose your yard too.

I used AI to make the artwork. [Here's how I made it](docs/artwork.md). If you find a bug, you can [open an issue](https://github.com/Yoshino2000/hindsight-garden/issues).

[Usage guide](docs/usage.en.md) · [Development](docs/development.md) · [What's been tested](docs/verification.md) · [MIT license](LICENSE) · By Yoshino2000
