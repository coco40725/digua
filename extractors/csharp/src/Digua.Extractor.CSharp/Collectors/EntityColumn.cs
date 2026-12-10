using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>類別上一個對到欄位的屬性；IsComputed 是資料庫算的欄位，IsGenerated 是資料庫產生的主鍵，新增時都不送。</summary>
public sealed record EntityColumn(string Name, IPropertySymbol Property, bool IsKey, bool IsGenerated, bool IsComputed);
