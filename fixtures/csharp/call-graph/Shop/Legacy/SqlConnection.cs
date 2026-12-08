namespace Microsoft.Data.SqlClient;

public sealed class SqlConnection(string connectionString) : IDisposable
{
    public string ConnectionString { get; } = connectionString;

    public void Dispose()
    {
    }
}
