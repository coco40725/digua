use std::io::ErrorKind;
use std::net::TcpStream;
use std::sync::mpsc::{Receiver, TryRecvError};

use serde_json::json;
use tungstenite::{Error, Message, WebSocket};

use crate::terminal_event::TerminalEvent;
use crate::terminal_input::TerminalInput;
use crate::terminal_session::TerminalSession;

/// 一條終端機 WebSocket：先送目前狀態和重播，之後輪流收畫面的輸入、送程式的輸出，直到連線關掉。
pub fn serve_terminal_connection(
    mut websocket: WebSocket<TcpStream>,
    session: &TerminalSession,
) -> Result<(), String> {
    let attachment = session.attach();
    let attached = Message::text(attachment.to_control_text());

    send_message(&mut websocket, attached)?;

    if !attachment.replay.is_empty() {
        let replay = Message::binary(attachment.replay.clone());

        send_message(&mut websocket, replay)?;
    }

    while read_client_message(&mut websocket, session)? {
        forward_events(&mut websocket, &attachment.events)?;
    }

    Ok(())
}

fn read_client_message(
    websocket: &mut WebSocket<TcpStream>,
    session: &TerminalSession,
) -> Result<bool, String> {
    let applied = match websocket.read() {
        Ok(Message::Text(message_text)) => {
            TerminalInput::parse(&message_text).and_then(|input| apply_input(session, input))
        }
        Ok(Message::Binary(input_bytes)) => session.write_input(&input_bytes),
        Ok(Message::Close(_)) | Err(Error::ConnectionClosed | Error::AlreadyClosed) => {
            return Ok(false);
        }
        Ok(_) => Ok(()),
        Err(Error::Io(error)) if is_poll_timeout(error.kind()) => Ok(()),
        Err(error) => return Err(format!("the terminal connection broke: {error}")),
    };

    if let Err(message) = applied {
        let failure = json!({ "type": "error", "message": message }).to_string();

        send_message(websocket, Message::text(failure))?;
    }

    Ok(true)
}

fn apply_input(session: &TerminalSession, input: TerminalInput) -> Result<(), String> {
    match input {
        TerminalInput::Input { data } => session.write_input(data.as_bytes()),
        TerminalInput::Resize { cols, rows } => session.resize(rows, cols),
        TerminalInput::Start { command } => session.start(&command),
        TerminalInput::Restart => session.restart(),
    }
}

fn forward_events(
    websocket: &mut WebSocket<TcpStream>,
    events: &Receiver<TerminalEvent>,
) -> Result<(), String> {
    loop {
        let event = match events.try_recv() {
            Ok(event) => event,
            Err(TryRecvError::Empty) => break,
            Err(TryRecvError::Disconnected) => return Err("the terminal session ended".to_owned()),
        };

        send_message(websocket, encode_event(event))?;
    }

    websocket
        .flush()
        .map_err(|error| format!("the terminal output could not be sent: {error}"))
}

fn encode_event(event: TerminalEvent) -> Message {
    match event {
        TerminalEvent::Output(output) => Message::binary(output),
        control => Message::text(control.to_control_text().unwrap_or_default()),
    }
}

fn send_message(websocket: &mut WebSocket<TcpStream>, message: Message) -> Result<(), String> {
    websocket
        .send(message)
        .map_err(|error| format!("the terminal output could not be sent: {error}"))
}

fn is_poll_timeout(kind: ErrorKind) -> bool {
    matches!(kind, ErrorKind::WouldBlock | ErrorKind::TimedOut)
}
