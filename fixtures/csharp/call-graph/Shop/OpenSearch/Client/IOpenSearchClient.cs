namespace OpenSearch.Client;

public interface IOpenSearchClient
{
    Task<object> SearchAsync<TDocument>()
        where TDocument : class;
}
