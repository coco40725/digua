use std::path::PathBuf;

use digua_core::ui_language::UiLanguage;
use serde_json::{Value, json};

use crate::freshness_check::FreshnessCheck;
use crate::freshness_watch::FreshnessWatch;
use crate::http_exchange::{TEXT, is_local_host, parse_json_body, respond_json, route_request};
use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::report_source::ReportSource;

const FRESHNESS_PATH: &str = "/api/freshness";

/// 給了 `--report` 的 `digua serve`：服務那份報告；`source.json` 記得 repo 和 branch 時，也在背景跟 origin 比對。
pub struct ReportSession {
    folder: PathBuf,
    page_token: String,
    freshness: FreshnessWatch,
}

impl ReportSession {
    pub fn new(folder: PathBuf, page_token: String, freshness: FreshnessWatch) -> Self {
        Self {
            folder,
            page_token,
            freshness,
        }
    }

    pub fn route(&self, request: &HttpRequest, now: &str) -> HttpResponse {
        let is_freshness = request.path == FRESHNESS_PATH && is_local_host(&request.host);

        match (request.method.as_str(), is_freshness) {
            ("GET", true) => self.describe_freshness(request.language, false),
            ("POST", true) => self.schedule_freshness_check(request),
            _ => route_request(request, &self.folder, None, now, &self.page_token),
        }
    }

    fn schedule_freshness_check(&self, request: &HttpRequest) -> HttpResponse {
        if let Err(response) = parse_json_body::<Value>(request) {
            return response;
        }

        self.describe_freshness(request.language, true)
    }

    fn describe_freshness(&self, language: UiLanguage, may_check: bool) -> HttpResponse {
        let source = match ReportSource::find(&self.folder) {
            Ok(found) => found,
            Err(message) => return HttpResponse::new(500, TEXT, message),
        };
        let check = source.as_ref().and_then(|known| {
            let repository = known.repository.as_deref()?;

            FreshnessCheck::create(repository, known, language)
        });
        let Some(recorded_check) = check else {
            return HttpResponse::new(
                404,
                TEXT,
                "the report does not record its repo and branches",
            );
        };

        if may_check {
            self.freshness.start_due_check(recorded_check);
        }

        let mut body = self.freshness.describe();

        body["outdated"] = json!(false);
        body["rerun"] = Value::Null;

        respond_json(200, &body)
    }
}
