namespace Elastic.Clients.Elasticsearch;

public sealed class IndexName
{
    public static implicit operator IndexName(string name) => new();
}
