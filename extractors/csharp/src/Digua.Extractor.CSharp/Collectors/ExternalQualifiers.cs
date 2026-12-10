namespace Digua.Extractor.CSharp.Collectors;

/// <summary>從參數讀到、要接在服務名與方法名後面的文字，以及服務名是不是推測的。</summary>
public sealed record ExternalQualifiers(string? Service, string? Target, bool IsServiceGuessed);
