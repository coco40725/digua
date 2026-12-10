use serde::Serialize;

/// 報告做好之後，它分析的某個 branch 又多了幾個 commit。
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BranchLag {
    pub branch: String,
    pub new_commits: u64,
}
