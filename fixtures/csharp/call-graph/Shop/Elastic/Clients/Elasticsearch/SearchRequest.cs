namespace Elastic.Clients.Elasticsearch;

public sealed class SearchRequest(Indices? indices)
{
    public Indices? Indices { get; } = indices;
}
