# HexGL

HexGL is a futuristic, HTML5 racing game by
[Thibaut Despoulain](http://bkcore.com), built with WebGL and JavaScript.

## Requirements

- A modern browser with WebGL enabled
- A local HTTP server

## Run locally

From the repository root:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/index.html`.

An npm script is also available if Node.js is installed:

```bash
npm start
```

Do not open `index.html` through `file://`: browsers restrict textures and other
resources in local file contexts.

## Controls

| Control | Action |
| --- | --- |
| Arrow keys or A/D | Steer |
| Arrow Up or W | Accelerate |
| Arrow Down or S | Brake |
| Touch controls | Steering and acceleration on touch devices |
| Gamepad | Steering through the Gamepad API |
| Leap Motion | Optional controller support |

Use the main menu to change controls, quality, HUD, and god mode.
The main menu is keyboard accessible: use Tab to focus an option and Enter or
Space to activate it.

## Pause behavior

The race automatically pauses when the browser tab becomes hidden or the
window loses focus. Returning to the game resumes the timer and restores the
previous control state.

## Full-size textures

The repository includes a lower-resolution texture set for faster loading.
To use the full-size set, replace `textures` with `textures.full`:

```bash
mv textures textures.standard
mv textures.full textures
```

Restore it with:

```bash
mv textures textures.full
mv textures.standard textures
```

## Project structure

- `index.html` - game entry point and script loading
- `launch.js` - menu, configuration, and game initialization
- `bkcore/` - game engine and rendering code
- `bkcore.coffee/` - CoffeeScript sources and generated JavaScript
- `geometries/` - track and ship models
- `textures/` - standard and game texture assets
- `libs/` - bundled WebGL and UI libraries

## Troubleshooting

- If WebGL is unavailable, enable hardware acceleration or update the browser.
- If assets do not load, verify that the game is running through HTTP and not
  from a local file.
- URL settings accept numeric indices. For example:
  `?quality=2&hud=1`.

## License

Unless specified in a file, the code and resources are licensed under the
MIT License. See [LICENSE](LICENSE).
