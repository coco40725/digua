namespace Microsoft.Data.SqlClient;

public sealed class SqlCommand(string cmdText)
{
    public SqlCommand()
        : this(string.Empty)
    {
    }

    public string CommandText { get; set; } = cmdText;
}
