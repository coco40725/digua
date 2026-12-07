namespace Elastic.Clients.Elasticsearch;

public sealed class IndexRequestDescriptor<TDocument>
{
    public IndexRequestDescriptor<TDocument> Index(IndexName index) => this;
}
