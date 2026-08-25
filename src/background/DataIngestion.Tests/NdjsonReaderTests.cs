using System.Text;
using Microsoft.CopilotDashboard.DataIngestion.Services;
using Xunit;

namespace DataIngestion.Tests;

public class NdjsonReaderTests
{
    private record SamplePoint(int Id, string Name);

    private static Stream ToStream(string content) => new MemoryStream(Encoding.UTF8.GetBytes(content));

    [Fact]
    public void ReadLines_ParsesOneObjectPerLine()
    {
        var ndjson = "{\"Id\":1,\"Name\":\"a\"}\n{\"Id\":2,\"Name\":\"b\"}\n";

        var results = NdjsonReader.ReadLines<SamplePoint>(ToStream(ndjson)).ToList();

        Assert.Equal(2, results.Count);
        Assert.Equal(1, results[0].Id);
        Assert.Equal("a", results[0].Name);
        Assert.Equal(2, results[1].Id);
        Assert.Equal("b", results[1].Name);
    }

    [Fact]
    public void ReadLines_SkipsBlankLines()
    {
        var ndjson = "{\"Id\":1,\"Name\":\"a\"}\n\n   \n{\"Id\":2,\"Name\":\"b\"}\n";

        var results = NdjsonReader.ReadLines<SamplePoint>(ToStream(ndjson)).ToList();

        Assert.Equal(2, results.Count);
    }

    [Fact]
    public void ReadLines_SkipsUnparsableLinesWithoutThrowing()
    {
        var ndjson = "{\"Id\":1,\"Name\":\"a\"}\nnot json at all\n{\"Id\":2,\"Name\":\"b\"}\n";

        var results = NdjsonReader.ReadLines<SamplePoint>(ToStream(ndjson)).ToList();

        Assert.Equal(2, results.Count);
        Assert.Equal(1, results[0].Id);
        Assert.Equal(2, results[1].Id);
    }

    [Fact]
    public void ReadLines_EmptyStreamReturnsNoItems()
    {
        var results = NdjsonReader.ReadLines<SamplePoint>(ToStream(string.Empty)).ToList();

        Assert.Empty(results);
    }
}
