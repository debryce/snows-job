# Snow's Job

A snowman adventure inside a snow globe.

## [⬇ Download the game (Windows)](https://github.com/debryce/snows-job/releases/latest/download/Snows-Job-Setup.exe)

1. Download **Snows-Job-Setup.exe** with the link above and open it.
2. Windows may say "Windows protected your PC", because the game isn't signed. Click **More info**, then **Run anyway**.
3. The game installs itself, puts a shortcut on your desktop and starts.

It is free, and it never goes online. F11 switches between full screen and a window.

## The code

Everything in the game is made in code with [Three.js](https://threejs.org): the models, the textures and the sounds. It is in [`game`](game), starting at [`main.js`](game/main.js). [`app`](app) is the window it runs in.

To run it from the code, install [Node.js](https://nodejs.org), then:

```
npm install
npm start
```

`npm run build` makes the installer.

## License

[MIT](LICENSE)
