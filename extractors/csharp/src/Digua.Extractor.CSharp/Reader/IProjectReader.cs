namespace Digua.Extractor.CSharp.Reader;

/// <summary>把 repo 裡的 C# 專案讀成 Roslyn 的 Compilation；讀不了的專案附上略過的原因。</summary>
public interface IProjectReader
{
    ReadResult Read(string repositoryRoot);
}
