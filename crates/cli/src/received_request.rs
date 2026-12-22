use std::io::{BufRead, BufReader, Read};
use std::net::{TcpListener, TcpStream};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::Duration;

use crate::http_request::HttpRequest;

const MAX_HEAD_BYTES: usize = 16 * 1024;
const MAX_BODY_BYTES: usize = 1024 * 1024;
const SILENT_TIMEOUT: Duration = Duration::from_secs(120);
const READ_TIMEOUT: Duration = Duration::from_secs(5);

/// 一條已經讀完請求的連線：請求本身（或讀不成時要回的狀態碼與原因），和 socket 裡多讀到的內容。
pub struct ReceivedRequest {
    pub stream: TcpStream,
    pub request: Result<HttpRequest, (u16, String)>,
    pub buffered_bytes: Vec<u8>,
}

impl ReceivedRequest {
    fn read(stream: TcpStream) -> Result<Option<Self>, String> {
        if !has_incoming_bytes(&stream)? {
            return Ok(None);
        }

        stream
            .set_read_timeout(Some(READ_TIMEOUT))
            .map_err(|error| error.to_string())?;

        let mut reader = BufReader::new(&stream);
        let request = read_request(&mut reader);
        let buffered_bytes = reader.buffer().to_vec();

        Ok(Some(Self {
            stream,
            request,
            buffered_bytes,
        }))
    }
}

/// 每條連線在自己的執行緒讀請求，讀完的照順序交出來；還沒送資料的連線不會擋住別的。
pub fn receive_requests(listener: TcpListener) -> Result<Receiver<ReceivedRequest>, String> {
    let (request_sender, received_requests) = channel();

    std::thread::Builder::new()
        .name("digua-accept".to_owned())
        .spawn(move || spawn_readers(&listener, &request_sender))
        .map_err(|error| format!("the connection thread could not start: {error}"))?;

    Ok(received_requests)
}

fn spawn_readers(listener: &TcpListener, request_sender: &Sender<ReceivedRequest>) {
    for connection in listener.incoming() {
        let spawned = connection
            .map_err(|error| error.to_string())
            .and_then(|stream| spawn_reader(stream, request_sender.clone()));

        if let Err(message) = spawned {
            eprintln!("digua serve: {message}");
        }
    }
}

fn spawn_reader(stream: TcpStream, request_sender: Sender<ReceivedRequest>) -> Result<(), String> {
    std::thread::Builder::new()
        .name("digua-request".to_owned())
        .spawn(move || forward_request(stream, &request_sender))
        .map(|_| ())
        .map_err(|error| format!("the request thread could not start: {error}"))
}

fn forward_request(stream: TcpStream, request_sender: &Sender<ReceivedRequest>) {
    match ReceivedRequest::read(stream) {
        Ok(Some(received)) => {
            let _ = request_sender.send(received);
        }
        Ok(None) => {}
        Err(message) => eprintln!("digua serve: {message}"),
    }
}

fn has_incoming_bytes(stream: &TcpStream) -> Result<bool, String> {
    stream
        .set_read_timeout(Some(SILENT_TIMEOUT))
        .map_err(|error| error.to_string())?;

    let peeked = stream.peek(&mut [0]);

    Ok(peeked.is_ok_and(|byte_count| byte_count > 0))
}

fn read_request(reader: &mut BufReader<&TcpStream>) -> Result<HttpRequest, (u16, String)> {
    let head = read_head(reader)?;
    let mut request = HttpRequest::parse_head(&head).map_err(|message| (400, message))?;

    if request.content_length > MAX_BODY_BYTES {
        return Err((413, format!("the body is over {MAX_BODY_BYTES} bytes")));
    }

    request.body = vec![0; request.content_length];
    reader
        .read_exact(&mut request.body)
        .map_err(|error| (400, format!("the body could not be read: {error}")))?;

    Ok(request)
}

fn read_head(reader: &mut BufReader<&TcpStream>) -> Result<String, (u16, String)> {
    let mut head = String::new();

    loop {
        let read_bytes = reader
            .read_line(&mut head)
            .map_err(|error| (400, format!("the request could not be read: {error}")))?;

        if read_bytes == 0 || head.ends_with("\r\n\r\n") || head.ends_with("\n\n") {
            return Ok(head);
        }

        if head.len() > MAX_HEAD_BYTES {
            return Err((413, format!("the headers are over {MAX_HEAD_BYTES} bytes")));
        }
    }
}
