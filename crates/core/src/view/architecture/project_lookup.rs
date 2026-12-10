use crate::schema::ProjectEntry;
use crate::view::architecture::SystemRegion;

const CSHARP_PREFIX: &str = "cs:";
const TYPESCRIPT_PREFIX: &str = "ts:";

/// 系統地圖上的一個專案：名稱、專案檔路徑、分區，前端專案另外記它的資料夾。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProjectLookup {
    pub name: String,
    pub path: String,
    pub region: SystemRegion,
    pub assembly: Option<String>,
    pub directory: String,
}

impl ProjectLookup {
    #[must_use]
    pub fn new(project: &ProjectEntry) -> Self {
        let directory = project
            .path
            .rsplit_once('/')
            .map_or("", |(directory, _)| directory)
            .to_owned();
        let directory_name = directory.rsplit('/').next().unwrap_or_default();
        let name = match &project.assembly {
            Some(assembly) => assembly.clone(),
            None if directory_name.is_empty() => project.path.clone(),
            None => directory_name.to_owned(),
        };

        Self {
            name,
            path: project.path.clone(),
            region: if project.assembly.is_some() {
                SystemRegion::Backend
            } else {
                SystemRegion::Frontend
            },
            assembly: project.assembly.clone(),
            directory,
        }
    }

    #[must_use]
    pub fn is_owner(&self, symbol_id: &str) -> bool {
        if let Some(rest) = symbol_id.strip_prefix(CSHARP_PREFIX) {
            let assembly = rest.split(':').next().unwrap_or_default();

            return self.assembly.as_deref() == Some(assembly);
        }

        symbol_id
            .strip_prefix(TYPESCRIPT_PREFIX)
            .is_some_and(|path| {
                self.assembly.is_none()
                    && (self.directory.is_empty()
                        || path.starts_with(&format!("{}/", self.directory)))
            })
    }
}
