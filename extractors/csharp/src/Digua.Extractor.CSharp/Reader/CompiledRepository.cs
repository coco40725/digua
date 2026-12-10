using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Reader;

/// <summary>讀進來的 repo：被引用的專案排前面的 Compilation，以及照專案順序排的同一批 Compilation。</summary>
public sealed record CompiledRepository(string RepositoryRoot, IReadOnlyList<Compilation> Compilations, IReadOnlyList<Compilation> CompilationsInProjectOrder);
