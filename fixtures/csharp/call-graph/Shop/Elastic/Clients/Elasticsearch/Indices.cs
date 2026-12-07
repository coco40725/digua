namespace Elastic.Clients.Elasticsearch;

public sealed class Indices
{
    public static Indices Parse(string names) => new();

    public static implicit operator Indices(string names) => Parse(names);
}
