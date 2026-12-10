namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>資料表結構從哪裡讀來；C# extractor 只讀 EF Core 的 model。</summary>
public enum SchemaTableSource
{
    EfCore,
}
