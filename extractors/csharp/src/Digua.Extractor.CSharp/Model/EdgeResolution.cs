namespace Digua.Extractor.CSharp.Model;

/// <summary>這條邊怎麼來的：直接呼叫，或把方法當參數傳。</summary>
public enum EdgeResolution
{
    Exact,
    Delegate,
}
