namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>資料表結構從哪裡讀來：EF Core 的 model，或不屬於 EF Core 的類別上的 [Table]。</summary>
public enum SchemaTableSource
{
    EfCore,
    EntityAttribute,
}
