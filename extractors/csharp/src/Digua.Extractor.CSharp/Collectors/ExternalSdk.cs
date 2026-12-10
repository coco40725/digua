using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一個認得的 SDK client 型別；ServiceParameter 的常數接在服務名後面，TargetParameter 的常數接在方法名後面。</summary>
public sealed record ExternalSdk(string Namespace, string TypeName, ExternalCallKind Kind, string Service, string? ServiceParameter, string? TargetParameter);
