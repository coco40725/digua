use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use digua_core::ui_language::UiLanguage;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::analysis_job::{AnalysisJob, lock_state};
use crate::analysis_status::AnalysisStatus;
use crate::analyzer_fingerprint::compute_analyzer_fingerprint;
use crate::change_listing::ChangeListing;
use crate::extractor_paths::ExtractorPaths;
use crate::folder_listing::FolderListing;
use crate::freshness_check::FreshnessCheck;
use crate::freshness_status::FreshnessStatus;
use crate::http_exchange::{HTML, JSON, TEXT, is_local_host, refuse_foreign_host, route_request};
use crate::http_request::HttpRequest;
use crate::http_response::HttpResponse;
use crate::merge_request_lookup::MergeRequestLookup;
use crate::opened_report::OpenedReport;
use crate::recent_projects::RecentProjects;
use crate::report::render_serve_page;
use crate::report_source::ReportSource;
use crate::repository_failure::{RepositoryFailure, find_repository, trust_repository};
use crate::runner::ExtractorRuntime;
use crate::saved_report::SavedReport;
use crate::serve_registration::ServeRegistration;
use crate::start_state::StartState;
use crate::user_dirs::UserDirs;

/// 沒給 `--report` 的 `digua serve`：起始頁選 repo、選 MR、跑分析，做好之後照常服務 viewer。
pub struct StartSession {
    shared_state: Arc<Mutex<StartState>>,
    user_dirs: UserDirs,
    extractors: ExtractorPaths,
    page_token: String,
    freshness_interval: Option<Duration>,
}

#[derive(Deserialize)]
struct ProjectRequest {
    path: PathBuf,
}

#[derive(Deserialize)]
struct SavedReportRequest {
    path: PathBuf,
    label: String,
}

#[derive(Deserialize)]
struct LinkRequest {
    link: String,
}

#[derive(Deserialize)]
struct FolderRequest {
    path: Option<PathBuf>,
}

const FILESYSTEM_ROOT: &str = "/";

impl StartSession {
    pub fn new(
        user_dirs: UserDirs,
        extractors: ExtractorPaths,
        page_token: String,
        registration: Option<Arc<ServeRegistration>>,
        freshness_interval: Option<Duration>,
    ) -> Self {
        let start_state = StartState {
            analysis: AnalysisStatus::Idle,
            opened_report: None,
            registration,
            freshness: FreshnessStatus::default(),
            fetch_gate: Arc::new(Mutex::new(())),
        };

        Self {
            shared_state: Arc::new(Mutex::new(start_state)),
            user_dirs,
            extractors,
            page_token,
            freshness_interval,
        }
    }

    pub fn shared_state(&self) -> Arc<Mutex<StartState>> {
        Arc::clone(&self.shared_state)
    }

    pub fn route(&self, request: &HttpRequest, now: &str) -> HttpResponse {
        if !is_local_host(&request.host) {
            return refuse_foreign_host();
        }

        let outcome = match (request.method.as_str(), request.path.as_str()) {
            ("GET", "/" | "/start") => {
                render_serve_page(&self.page_token).map(|page| HttpResponse::new(200, HTML, page))
            }
            ("GET", "/api/session") => Ok(self.describe_session()),
            ("GET", "/api/projects") => self.list_projects(),
            ("POST", "/api/projects") => self.add_project(request),
            ("POST", "/api/folders") => Ok(self.list_folders(request)),
            ("POST", "/api/merge-request-link") => self.load_link_target(request),
            ("POST", "/api/reports") => Ok(self.list_saved_reports(request)),
            ("POST", "/api/reports/open") => Ok(self.open_saved_report(request)),
            ("POST", "/api/trusted-repositories") => self.trust_project(request),
            ("POST", "/api/changes") => Ok(list_changes(request)),
            ("GET", "/api/analysis") => Ok(self.describe_analysis()),
            ("POST", "/api/analysis") => Ok(self.start_analysis(request)),
            ("GET", "/api/freshness") => Ok(self.describe_freshness(request.language, false)),
            ("POST", "/api/freshness") => Ok(self.schedule_freshness_check(request)),
            _ => Ok(self.route_report_request(request, now)),
        };

        outcome.unwrap_or_else(|message| HttpResponse::new(500, TEXT, message))
    }

    fn describe_session(&self) -> HttpResponse {
        let state = lock_state(&self.shared_state);
        let opened_report = state
            .opened_report
            .as_ref()
            .map(|report| json!({ "title": report.title }));

        respond_json(200, &json!({ "start_page": true, "report": opened_report }))
    }

    fn list_projects(&self) -> Result<HttpResponse, String> {
        let recent = RecentProjects::load(&self.user_dirs.projects_file())?;
        let projects: Vec<Value> = recent
            .projects
            .iter()
            .map(|project| describe_project(project))
            .collect();
        let extractors = json!({
            "csharp": self.extractors.csharp,
            "typescript": self.extractors.typescript,
        });
        let runtimes = json!({
            "dotnet": ExtractorRuntime::Dotnet.locate(),
            "node": ExtractorRuntime::Node.locate(),
        });

        Ok(respond_json(
            200,
            &json!({ "projects": projects, "extractors": extractors, "runtimes": runtimes }),
        ))
    }

    fn add_project(&self, request: &HttpRequest) -> Result<HttpResponse, String> {
        let project_request: ProjectRequest = match parse_json_body(request) {
            Ok(parsed) => parsed,
            Err(response) => return Ok(response),
        };
        let repository = match find_repository(&project_request.path) {
            Ok(toplevel) => toplevel,
            Err(failure) => return Ok(respond_repository_failure(&failure, request.language)),
        };

        self.remember_project(&repository)
    }

    fn remember_project(&self, repository: &Path) -> Result<HttpResponse, String> {
        let projects_file = self.user_dirs.projects_file();
        let mut recent = RecentProjects::load(&projects_file)?;

        recent.remember(repository);
        recent.save(&projects_file)?;

        Ok(respond_json(200, &describe_project(repository)))
    }

    fn trust_project(&self, request: &HttpRequest) -> Result<HttpResponse, String> {
        let project_request: ProjectRequest = match parse_json_body(request) {
            Ok(parsed) => parsed,
            Err(response) => return Ok(response),
        };

        match trust_repository(&project_request.path) {
            Ok(repository) => self.remember_project(&repository),
            Err(failure) => Ok(respond_repository_failure(&failure, request.language)),
        }
    }

    fn load_link_target(&self, request: &HttpRequest) -> Result<HttpResponse, String> {
        let link_request: LinkRequest = match parse_json_body(request) {
            Ok(parsed) => parsed,
            Err(response) => return Ok(response),
        };
        let recent = RecentProjects::load(&self.user_dirs.projects_file())?;

        match MergeRequestLookup::load(&link_request.link, &recent.projects, request.language) {
            Ok(lookup) => Ok(respond_json(200, &json!(lookup))),
            Err(message) => Ok(HttpResponse::new(400, TEXT, message)),
        }
    }

    fn list_saved_reports(&self, request: &HttpRequest) -> HttpResponse {
        let project_request: ProjectRequest = match parse_json_body(request) {
            Ok(parsed) => parsed,
            Err(response) => return response,
        };

        let analyzer_fingerprint = compute_analyzer_fingerprint(&self.extractors);

        match SavedReport::list(
            &self.user_dirs.cache,
            &project_request.path,
            &analyzer_fingerprint,
            request.language,
        ) {
            Ok(saved_reports) => respond_json(200, &json!(saved_reports)),
            Err(message) => HttpResponse::new(500, TEXT, message),
        }
    }

    fn open_saved_report(&self, request: &HttpRequest) -> HttpResponse {
        let report_request: SavedReportRequest = match parse_json_body(request) {
            Ok(parsed) => parsed,
            Err(response) => return response,
        };
        let analyzer_fingerprint = compute_analyzer_fingerprint(&self.extractors);
        let found = SavedReport::find(
            &self.user_dirs.cache,
            &report_request.path,
            &report_request.label,
            &analyzer_fingerprint,
            request.language,
        );
        let saved_report = match found {
            Ok(Some(saved_report)) => saved_report,
            Ok(None) => {
                let message = request.language.select(
                    "This report is no longer in the cache; analyze it again".to_owned(),
                    "這份報告已經不在快取裡，請重新分析一次".to_owned(),
                );

                return HttpResponse::new(404, TEXT, message);
            }
            Err(message) => return HttpResponse::new(500, TEXT, message),
        };
        let mut state = lock_state(&self.shared_state);

        if state.analysis.is_running() {
            let message = request.language.select(
                "An analysis is still running; wait for it to finish before opening another report"
                    .to_owned(),
                "還有分析在跑，等它跑完再打開別的報告".to_owned(),
            );

            return HttpResponse::new(409, TEXT, message);
        }

        state.open_report(saved_report.into_opened(&report_request.path));

        respond_json(200, &json!({ "opened": true }))
    }

    fn list_folders(&self, request: &HttpRequest) -> HttpResponse {
        let folder_request: FolderRequest = match parse_json_body(request) {
            Ok(parsed) => parsed,
            Err(response) => return response,
        };
        let folder = folder_request
            .path
            .or_else(|| self.user_dirs.home.clone())
            .unwrap_or_else(|| PathBuf::from(FILESYSTEM_ROOT));

        match FolderListing::load(&folder, self.user_dirs.home.as_deref(), request.language) {
            Ok(folder_listing) => respond_json(200, &json!(folder_listing)),
            Err(message) => HttpResponse::new(400, TEXT, message),
        }
    }

    fn describe_analysis(&self) -> HttpResponse {
        let state = lock_state(&self.shared_state);

        respond_json(200, &state.analysis.to_json())
    }

    fn start_analysis(&self, request: &HttpRequest) -> HttpResponse {
        let job: AnalysisJob = match parse_json_body(request) {
            Ok(parsed) => parsed,
            Err(response) => return response,
        };

        if self.extractors.is_empty() {
            let message = request.language.select(
                "digua found no extractor to run".to_owned(),
                "digua 找不到可以執行的 extractor".to_owned(),
            );

            return HttpResponse::new(400, TEXT, message);
        }

        let started = job.start(
            &self.shared_state,
            self.user_dirs.cache.clone(),
            self.extractors.clone(),
            request.language,
        );

        match started {
            Ok(()) => self.describe_analysis_accepted(),
            Err(message) => HttpResponse::new(409, TEXT, message),
        }
    }

    fn describe_analysis_accepted(&self) -> HttpResponse {
        let state = lock_state(&self.shared_state);

        respond_json(202, &state.analysis.to_json())
    }

    fn schedule_freshness_check(&self, request: &HttpRequest) -> HttpResponse {
        if let Err(response) = parse_json_body::<Value>(request) {
            return response;
        }

        self.describe_freshness(request.language, true)
    }

    fn describe_freshness(&self, language: UiLanguage, may_check: bool) -> HttpResponse {
        let opened_report = lock_state(&self.shared_state).opened_report.clone();
        let Some(report) = opened_report else {
            return respond_no_report(language);
        };
        let source = match ReportSource::find(&report.folder) {
            Ok(found) => found,
            Err(message) => return HttpResponse::new(500, TEXT, message),
        };
        let check = source
            .as_ref()
            .and_then(|known| FreshnessCheck::create(&report, known, language));
        let freshness = self.start_due_check(check.filter(|_| may_check), &report);
        let mut body = freshness.to_json();

        body["enabled"] = json!(self.freshness_interval.is_some());
        body["interval_seconds"] =
            json!(self.freshness_interval.map(|interval| interval.as_secs()));
        let analyzer_fingerprint = compute_analyzer_fingerprint(&self.extractors);

        body["outdated"] = json!(
            source
                .as_ref()
                .is_some_and(|known| !known.is_current_build(&analyzer_fingerprint))
        );
        body["rerun"] = json!(source.and_then(|known| known.describe_rerun(&report.repository)));

        respond_json(200, &body)
    }

    fn start_due_check(
        &self,
        check: Option<FreshnessCheck>,
        report: &OpenedReport,
    ) -> FreshnessStatus {
        let mut state = lock_state(&self.shared_state);
        let is_same_report = state.opened_report.as_ref() == Some(report);
        let is_due = self
            .freshness_interval
            .is_some_and(|interval| state.freshness.is_due(Instant::now(), interval));

        if let Some(due_check) =
            check.filter(|_| is_due && is_same_report && !state.analysis.is_running())
        {
            let generation = state.freshness.start(Instant::now());

            drop(state);
            due_check.spawn(Arc::clone(&self.shared_state), generation);

            return lock_state(&self.shared_state).freshness.clone();
        }

        state.freshness.clone()
    }

    fn route_report_request(&self, request: &HttpRequest, now: &str) -> HttpResponse {
        let report_folder = lock_state(&self.shared_state)
            .opened_report
            .as_ref()
            .map(|report| report.folder.clone());

        match report_folder {
            Some(folder) => route_request(request, &folder, now, &self.page_token),
            None if request.path.starts_with("/api/") => respond_no_report(request.language),
            None => HttpResponse::new(404, TEXT, "not found"),
        }
    }
}

fn list_changes(request: &HttpRequest) -> HttpResponse {
    let project_request: ProjectRequest = match parse_json_body(request) {
        Ok(parsed) => parsed,
        Err(response) => return response,
    };
    let listing = find_repository(&project_request.path)
        .map_err(|failure| failure.describe(request.language))
        .and_then(|repository| ChangeListing::load(&repository));

    match listing {
        Ok(change_listing) => respond_json(200, &json!(change_listing)),
        Err(message) => HttpResponse::new(400, TEXT, message),
    }
}

fn respond_no_report(language: UiLanguage) -> HttpResponse {
    let message = language.select(
        "No report is open yet; pick an MR or branch on the start page first".to_owned(),
        "還沒有打開報告，請先在起始頁選一個 MR 或 branch".to_owned(),
    );

    HttpResponse::new(409, TEXT, message)
}

fn respond_repository_failure(failure: &RepositoryFailure, language: UiLanguage) -> HttpResponse {
    match failure {
        RepositoryFailure::Untrusted(repository) => respond_json(
            409,
            &json!({ "untrusted_repository": repository, "message": failure.describe(language) }),
        ),
        _ => HttpResponse::new(400, TEXT, failure.describe(language)),
    }
}

fn describe_project(repository: &Path) -> Value {
    let name = repository.file_name().map_or_else(
        || repository.display().to_string(),
        |file_name| file_name.to_string_lossy().into_owned(),
    );

    json!({ "path": repository, "name": name })
}

fn parse_json_body<T: DeserializeOwned>(request: &HttpRequest) -> Result<T, HttpResponse> {
    if !request.content_type.starts_with(JSON) {
        return Err(HttpResponse::new(
            415,
            TEXT,
            "send the request as application/json",
        ));
    }

    serde_json::from_slice(&request.body).map_err(|error| {
        HttpResponse::new(400, TEXT, format!("the body could not be read: {error}"))
    })
}

fn respond_json(status: u16, body: &Value) -> HttpResponse {
    HttpResponse::new(status, JSON, body.to_string())
}
