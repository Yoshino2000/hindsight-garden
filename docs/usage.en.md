# Time Garden guide

[Home](../README.en.md) · [简体中文](usage.zh-CN.md)

## Planting

Click **Plant a flower** on the wooden sign.

- **Flower**: 8 kinds. They grow at the same speed and only look different.
- **Time to bloom**: 1 to 1440 minutes. Flowers are small under 45 minutes, large from 2 hours, and medium in between.
- **Grows during**: choose a Backglance category or group, or type an app name or a website. Up to 20 items, and any one of them is enough. If several match at once, the time still counts once.
- **Name**: write your own or click **Random name**.
- **More**: a note, losing progress, notifications, replanting after a bloom, and saving a plan.

You can grow one flower at a time. Click the pot to change the name, the note or **Grows during**. Progress is kept.

### How apps and websites match

- Upper and lower case don't matter in app names, and you can leave out `.exe`. Part of the name is enough unless you check **Match the full name**.
- Websites match by domain. `example.com` includes `docs.example.com` but not `notexample.com`. Pages on the same site can't be told apart.
- Renaming a category doesn't affect the flower. If you delete a category, that item stops counting and you need to choose another.

### Why it isn't growing

Click the pot and open **Why it isn't growing**. It shows the current app, website and category.

- Growth stops when you pause it or leave the computer.
- Some browsers don't share the address, and Backglance's privacy settings can block it.
- After a restart, switch windows once to start counting.
- Time while Backglance was closed doesn't count.

## Losing progress

Off by default. When it is on, you lose progress once if you switch to something not under **Grows during** for longer than the seconds you set (0 to 300).

- A percentage is taken from the current progress. At 40 minutes, losing 10% leaves 36.
- Minutes are subtracted, down to zero.
- You lose progress once per absence, even if you move between several other apps.
- You lose nothing when you pause or leave the computer.

## Garden and album

You see this week's flowers first. The arrow at the top left goes back a week. A garden holds 25 flowers, and then the next one starts.

Click a flower to see when it was planted and when it bloomed. You can rename it, add a note or remove it. **A removed flower can't be brought back.**

The album lists the weeks. Type a date to jump to one. Weeks start on Monday at midnight. If a flower took several weeks, all of its time counts in the week it bloomed.

**Photo** hides the buttons. Take your screenshot, then click to bring them back.

## Things in the yard

They depend on how many hours the flowers in your garden add up to:

| Hours | What you get |
| --: | --- |
| 5 | Pond |
| 20 | Shed |
| 50 | Lamp |
| 100 | Tree |
| 200 | Cat |

Removing flowers lowers the total, so something may disappear again. An earlier week shows the yard as it was then.

## Rare colors

Each kind has one, with a 5% chance per flower. The color is chosen when you plant and shown when it blooms. Restarting or reloading won't change it, and the chance never goes up.

## Badges

There are 52, for numbers, kinds, time, categories and rare colors. You keep them even if you remove the flowers.

Time badges started counting in version 0.15.0. Flowers from before that are not included.

Some garden views unlock too: rain with 1 flower, evening with 10, and cherry blossom with all 8 kinds.

## Settings

- **Animation**: flowers sway, and now and then a bird or a butterfly passes. It turns off if your system asks for reduced motion.
- **Colors**: light, dark, or the same as your operating system. The Backglance theme has no effect here.
- **Language**: English, Chinese or Japanese. Names and notes you wrote are never translated.
- **Show only the pot**: hides the garden and leaves the pot and the sign.

The island shows the time left and has a pause button. It shows one plugin at a time. To keep the garden off it, click the pot and turn off **Show on the island**. On Windows this needs Backglance 0.11.1 or later.

## Updating and backups

Install the new version over the old one. Don't uninstall first. Your flowers, album, plans, badges and the flower you are growing are kept.

Version 0.24.0 doesn't change the data format, so 0.23.0 can still open it. Don't go back further than that. 0.15.0 and earlier can't read the data at all.

If your garden is large, close Backglance and copy the plugin's database file before updating. The plugin can store up to 64 MB. When storage is full you get a message, and no flowers are deleted.

## Permissions and data

| Permission | What it is for |
| --- | --- |
| `focus.changed` | Hear when you switch windows or leave the computer |
| `focus.app` | Read the app name |
| `focus.title` | Read the website's domain. The window title comes with it and is not stored |
| `focus.category` | Read the current category |
| `categories.read` | List your categories |
| `super_categories.read` | List your groups |
| `notifications` | Tell you when a flower blooms |
| `island` | Show the time left on the island and react to its pause button |

The plugin never goes online. It doesn't read your earlier activity or change your categories. Your flowers, plans, notes, badges and settings are stored on this computer, along with the most recent app, domain and category.

If you choose to delete plugin data when you uninstall, the garden is deleted too.
