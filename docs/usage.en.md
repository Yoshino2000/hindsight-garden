# Time Garden guide

[Home](../README.en.md) · [简体中文](usage.zh-CN.md)

## Planting a flower

Click **Plant a flower** on the wooden sign. Fill in the fields below, then click **Plant**. Your flower grows if the app or website you're using or its category matches any item under **What counts**. Once it's had enough growing time, it blooms and goes into your yard.

- **Choose a flower** gives you 8 kinds of flowers to pick from. They all grow at the same rate. The only difference is how they look.
- For **Time to bloom**, enter a whole number of minutes from 1 to 1,440. Anything under 45 minutes gives you a small flower. At 2 hours or more, you get a large flower. Anything in between gives you a medium-sized flower.
- Under **What counts**, pick a **Category** or **Super-category** from Backglance, or enter an app name or web address. You can add up to 20 items. Time counts if any item matches, and it only counts once even if several items match.
- Enter a **Name** yourself or click **Random name**.

Expand **More options** to write a **Note** and set up **Time penalty when away**, **Bloom alerts**, and **Plant another like it when it blooms**. You can also click **Save as plan**.

You can only grow one flower at a time. Click the pot to change **Name**, **Note**, or **What counts**. You'll keep the time you've built up.

### Entering app names and web addresses

For **App**, you can enter part of the name. Capitalization doesn't matter, and you can leave off `.exe`. If you turn on **Match full name only**, you'll need to enter the full name.

**Website** only checks the domain. If you enter `example.com`, `docs.example.com` counts too, but `notexample.com` doesn't. You can't tell different pages on the same website apart.

### Checking why a flower isn't growing

Click the pot and open **Why it's not growing** to see the current app, website, and category.

- Growth stops when you pause it manually or step away from your computer.
- If the web address is missing, your browser may not share it, or Backglance's privacy settings may block it.
- Renaming a category won't affect the timer. If you delete a category, that item stops counting. Pick a replacement under **What counts**.
- After a restart, switch windows once to start the timer. Time spent with Backglance closed doesn't count.

## Time penalties for switching away

**Time penalty when away** is off by default. If you turn it on, set **Seconds before penalty** to a value from 0 to 300. You only lose time if you switch away from everything under **What counts** for longer than that.

There are two options for **Penalty type**.

- **Percentage** takes a percentage of the time you've built up. If you've built up 40 minutes, a 10% penalty leaves you with 36 minutes.
- **Minutes** takes off a fixed number of minutes. Your growing time can't drop below 0 minutes.

You only lose time once each time you switch away, even if you switch between several other apps before coming back. There's no penalty for pausing manually or stepping away from your computer.

## Your yard and album

By default, **Yard** shows the flowers that bloomed this week. Click the arrow in the top left to go back one week. Each yard holds 25 flowers. Once it's full, the next flower goes into a new yard.

**Album** lists your yards by week. Enter a date to jump to that week. Each week starts at midnight on Monday. If a flower takes several weeks to bloom, all its growing time counts toward the week it blooms.

### Viewing and editing a flower's record

Click a flower in your yard to see **Planted on** and **Bloomed on**. You can also click **Rename**, **Add note**, or **Remove**. If the flower already has a note, click **Edit note**. **Once you remove a flower, you can't get it back.**

### Hiding buttons for a screenshot

Click **Screenshot** to hide the buttons. After you take the screenshot, click anywhere on the screen to bring them back.

## What appears in your yard

As the growing time for all your flowers adds up, new things appear in your yard at the times shown below.

| **Total growing time** | What appears in your yard |
| ---: | --- |
| 5 hours | **Pond** |
| 20 hours | **Shed** |
| 50 hours | **Lamp** |
| 100 hours | **Tree** |
| 200 hours | **Cat** |

Removing a flower subtracts its growing time from the total, so some things in your yard may disappear too. When you go back to an earlier week, you'll see the yard as it looked that week.

## Rare colors

Each kind of flower has one rare color. About 1 in 20 flowers bloom in a rare color. The color is picked when you plant the flower, but you won't see it until the flower blooms. Restarting or reloading won't change it.

Going a long time without a rare color doesn't increase the chances of getting one on your next flower.

## Badges and yard scenery

There are 52 badges under **Badges**, grouped by **Count**, **Kind**, **Time**, **Category**, and **Rare colors**. You keep any badges you've earned when you remove a flower.

Tracking for **Time** badges started in version 0.15.0. Flowers from earlier versions don't count.

Under **Yard scenery**, you can choose **Rainy** after 1 flower blooms and **Evening** after 10 flowers bloom. To choose **Cherry blossoms**, all 8 kinds of flowers need to have bloomed.

## Settings

- With **Animation** on, flowers sway and a bird or butterfly occasionally flies by. If you turn on reduced motion in your system settings, animations turn off automatically.
- For **Color theme**, choose **Light**, **Dark**, or **Match system**. The Backglance theme has no effect on this setting.
- For **Language**, choose Chinese, English, or Japanese. Names and notes you write yourself won't be translated.
- **Show only the pot and sign** hides the flowers in your yard and the buttons at the top.

### The island

The island shows how much time is left until your flower blooms. You can also click **Pause** there. The island can only show one plugin at a time.

To hide **Time Garden** from the island, click the pot and turn off **Show on the island**.

On Windows, the island requires Backglance 0.11.1 or later.

## Updates and backups

Install the new version over the old one. Don't uninstall first. You'll keep all the flowers you've grown, your album, saved plans, badges, and the flower you're growing now.

If you've grown a lot of flowers, close Backglance before updating and make a backup copy of the plugin's database file.

The data format didn't change in version 0.24.0, so you can still open your yard if you go back to 0.23.0. Don't go back any further. Earlier versions may be unable to open your yard.

The plugin can store up to 64 MB of data. When storage is full, you'll see a warning. The plugin won't delete any flowers.

## Permissions and data

| Permission | What it's used for |
| --- | --- |
| `focus.changed` | Get notified when you switch windows or step away from your computer |
| `focus.app` | Read the app name |
| `focus.title` | Read the website domain. The window title comes with it, but the plugin doesn't save it |
| `focus.category` | Read the current category |
| `categories.read` | List your categories |
| `super_categories.read` | List your super-categories |
| `notifications` | Let you know when a flower blooms |
| `island` | Show the remaining time and the **Pause** button on the island |

The plugin doesn't connect to the internet. It doesn't read your past usage records or change your categories.

Your flowers, plans, notes, badges, and settings are stored on this computer. The plugin also saves the last app name, domain, and category it read on this computer.

If you choose to delete the plugin's data when you uninstall it, your yard will be deleted too.
