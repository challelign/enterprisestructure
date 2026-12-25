// Prints the AmuraDesign ASCII banner before dev/build scripts.
// Called from package.json via `predev` / `prebuild` hooks — zero deps.



// check this site to create this kind of text or art
// https://patorjk.com/software/taag/#p=display&f=Big+Mono+12&t=CHALLELIGN+T&x=none&v=4&h=4&w=80&we=false
const banner = String.raw`                                                      
  ░███▒ █    █   ██   █      █      ██████ █      █████   ▒███▒ ██   █
 ░█▒ ░█ █    █   ██   █      █      █      █        █    ░█▒ ░█ ██░  █
 █▒     █    █  ▒██▒  █      █      █      █        █    █▒     █▒▓  █
 █      █    █  ▓▒▒▓  █      █      █      █        █    █      █ █  █
 █      ██████  █░░█  █      █      ██████ █        █    █   ██ █ ▓▓ █
 █      █    █  █  █  █      █      █      █        █    █    █ █  █ █
 █▒     █    █ ▒████▒ █      █      █      █        █    █▒   █ █  ▓▒█
 ░█▒ ░▓ █    █ ▓▒  ▒▓ █      █      █      █        █    ▒█░ ░█ █  ░██
  ▒███▒ █    █ █░  ░█ ██████ ██████ ██████ ██████ █████   ▒███▒ █   ██                                                                    
`;

// Cyan + bold, reset after. Falls back to plain text when stdout isn't a TTY (e.g. CI logs).
const paint = process.stdout.isTTY ? (s) => `\x1b[1;36m${s}\x1b[0m` : (s) => s;

process.stdout.write(paint(banner) + '\n');
