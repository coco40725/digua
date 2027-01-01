//! 功能：執行和取消分析
//! 規則：repo 用不到的語言，缺工具也照樣分析

#![cfg(unix)]

use crate::fixtures::start_page::run_review;
use crate::fixtures::start_page_fixture::StartPageFixture;

/// 沒有 C# 專案的 repo，沒裝 .NET 也分析得完
#[test]
fn a_repo_without_csharp_projects_is_analyzed_when_dotnet_is_missing() {
    let fixture = StartPageFixture::new().unwrap();
    let server = fixture.start_server_lacking_dotnet().unwrap();

    let finished = run_review(&fixture, &server.address).unwrap();

    assert_eq!(finished["state"], "finished", "{finished}");
}
