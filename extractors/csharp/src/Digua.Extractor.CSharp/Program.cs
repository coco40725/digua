using System.Text.Json;
using System.Text.Json.Serialization;
using Digua.Extractor.CSharp;
using Digua.Extractor.CSharp.Snapshot;

var snapshotOutput = Console.Out;
var jsonOptions = new JsonSerializerOptions
{
    PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    Converters = { new JsonStringEnumConverter(JsonNamingPolicy.KebabCaseLower) },
};

Console.SetOut(Console.Error);

var requestText = await Console.In.ReadToEndAsync();
var request = JsonSerializer.Deserialize<ExtractorRequest>(requestText, jsonOptions);

if (request is null || request.ProtocolVersion != 1)
{
    await Console.Error.WriteLineAsync("expected an extractor request with protocol_version 1 on stdin");

    return 1;
}

var snapshot = ExtractionRun.ExtractSnapshot(request);

await snapshotOutput.WriteAsync(JsonSerializer.Serialize(snapshot, jsonOptions));
await snapshotOutput.FlushAsync();

return 0;
