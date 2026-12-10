export default {
  panel: {
    title: 'Terminal',
    label: 'Terminal panel',
    dockGroup: 'Panel position',
    dockRight: 'Dock on the right',
    dockBottom: 'Dock at the bottom',
    restart: 'Start again',
    collapse: 'Hide the terminal (Ctrl+`)',
    width: 'Resize the terminal panel',
    height: 'Resize the terminal panel',
    directory: 'Running in {directory}',
  },
  status: {
    idle: 'Not connected',
    connecting: 'Connecting',
    running: 'Running',
    reconnecting: 'Disconnected, reconnecting',
    exited: 'Exited',
    exitedCode: 'Exited with code {code}',
    exitedSignal: 'Stopped by signal {signal}',
    failed: 'Couldn’t start',
  },
  notice: {
    reload: 'Still can’t reach digua serve. If it was restarted, reload the page to connect again.',
    reloadAction: 'Reload page',
    failed: 'The command couldn’t start: {reason}',
    restartAction: 'Try again',
  },
  rail: {
    show: 'Show the terminal (Ctrl+`)',
    hide: 'Hide the terminal (Ctrl+`)',
  },
  help: {
    shortcut: 'The terminal panel runs your own claude (or the command given to digua serve --terminal-command). Press {toggle} to show or hide it; the buttons in its header move it to the right or the bottom.',
  },
};
