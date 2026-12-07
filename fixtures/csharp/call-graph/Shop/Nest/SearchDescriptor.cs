namespace Nest;

public sealed class SearchDescriptor<TDocument>
    where TDocument : class
{
    public SearchDescriptor<TDocument> QueryString(string query) => this;
}
