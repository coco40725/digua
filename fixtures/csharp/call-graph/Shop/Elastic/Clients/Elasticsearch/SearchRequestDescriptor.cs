namespace Elastic.Clients.Elasticsearch;

public sealed class SearchRequestDescriptor<TDocument>
{
    public SearchRequestDescriptor<TDocument> Index(Indices? indices) => this;

    public SearchRequestDescriptor<TDocument> QueryString(string query) => this;
}
