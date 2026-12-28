# Baecon Quiz

A quiz for a moderator and their friends. Every question has a German and an Italian answer, each with a text part and a number to guess.

- A correct text answer gets **3 points**.
- The closest guess gets **1 point**. If players tie, each of them gets it.

## Playing

1. The moderator opens `#/moderator`, creates a game and shares the QR code, link or game code.
2. Players join with their name.
3. The moderator starts the quiz, watches the answers come in and ends each round.
4. Everyone sees the correct answers and the points. After the last round, the winner is shown, followed by a chart of how the points developed and an overview of all answers.

Players can switch to spectator mode for good. Spectators see what the moderator sees, without the controls, and keep the points from rounds they finished.

On the results screen, the moderator can mark a text answer as correct or wrong, for example to accept a typo.

The game runs in the moderator's browser tab, so keep that tab open and the device awake. Reloading is fine: the game and the players come back.

## Questions

The sample questions are in `src/questions.json`. **They are public**, like everything else in this repository and on the site.

To keep your questions secret, don't commit them. Save them as a file on your computer and choose **Load questions file** in the lobby. The file stays in your browser; players only receive the correct answers of a round once it has ended.

```json
[
  {
    "question": "What is the capital and how many people live there?",
    "textLabel": "Capital",
    "guessLabel": "Population",
    "german": { "text": "Berlin", "guess": 3700000 },
    "italian": { "text": "Rome", "accepted": ["Roma", "Rom"], "guess": 2750000 }
  }
]
```

`accepted` is optional and lists other spellings that count. Upper and lower case, accents and punctuation never matter.

## Publishing on GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes the site.

## How players connect

Browsers find each other through the free public [PeerJS](https://peerjs.com) server and then exchange game data over WebRTC. Some company or guest networks block this; switching to mobile data usually helps.

To use your own PeerJS server, set `VITE_PEER_HOST` and `VITE_PEER_PORT` when building.

## Development

```bash
npm install
npm run dev
npm test
npm run build
```
