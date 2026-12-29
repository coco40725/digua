namespace Digua.Extractor.CSharp.Collectors;

/// <summary>測試碰到的真東西：瀏覽器、真的連線或後端、只建了 HttpClient、只送出 HTTP、換成假的 HTTP 回應、不認得但像會連外的套件。</summary>
public enum TestTouchKind
{
    Browser,
    Connection,
    HttpClient,
    HttpSend,
    HttpFake,
    Unrecognized,
}
