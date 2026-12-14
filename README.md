# What to wear this week

Live: https://joeglantern.github.io/odin-weather/

Type a town and the week hangs on a washing line: one set of clothes per day, pushed by the wind, with a raincoat when rain is likely. The page takes the colour of the sky there.

`api.js` asks for the weather, `weather.js` keeps only the parts the page needs and checks them, and `page.js` draws. Run the tests with `node --test`. The scripts are ES modules, so open the page through a local server.

The data comes from [Visual Crossing](https://www.visualcrossing.com/), which needs no key for a small number of searches a day. The place you type is sent to them. The last place and °C or °F are remembered in your browser.

Made for The Odin Project's JavaScript course.
