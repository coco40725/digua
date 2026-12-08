namespace Microsoft.Data.SqlClient;

public sealed class SqlCommand(string cmdText)
{
    public string CommandText { get; } = cmdText;
}
