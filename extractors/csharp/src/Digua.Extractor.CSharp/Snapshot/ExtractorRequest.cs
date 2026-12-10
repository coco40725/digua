namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>digua 交給 extractor 的請求：要分析的檔案樹與版本。</summary>
public sealed record ExtractorRequest(int ProtocolVersion, string RepositoryRoot, string Revision);
