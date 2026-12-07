namespace Nest;

public interface IElasticClient
{
    Task<object> SearchAsync<TDocument>(Func<SearchDescriptor<TDocument>, SearchDescriptor<TDocument>>? selector = null)
        where TDocument : class;
}
