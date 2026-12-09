using ImageLibrary.Api;
using ImageLibrary.Api.Stores;
using Microsoft.AspNetCore.Diagnostics;

var builder = WebApplication.CreateBuilder(args);
// Settings come from the same variable names the other backends use (STORAGE_PROVIDER, LOCAL_ROOT, ...); use `--urls` or ASPNETCORE_URLS for the port.
// `dotnet run` works from the project folder, so the default sample-images path is resolved from there.
var sampleImages = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, "..", "..", "sample-images"));
var settings = Settings.From(key => builder.Configuration[key] ?? (key == "LOCAL_ROOT" ? sampleImages : null));
var clock = TimeProvider.System;

builder.Services.AddSingleton(settings);
builder.Services.AddSingleton(clock);
builder.Services.AddSingleton(provider => StoreFactory.Build(provider.GetRequiredService<Settings>(), provider.GetRequiredService<TimeProvider>()));
builder.Services.AddSingleton(provider => new ImageService(provider.GetRequiredService<IImageStore>(), settings.PageSize));
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase);
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(settings.CorsOrigins).WithMethods("GET", "OPTIONS").AllowAnyHeader().AllowCredentials()));

var app = builder.Build();
app.UseCors();
app.UseExceptionHandler(handler => handler.Run(async context =>
{
    var error = context.Features.Get<IExceptionHandlerFeature>()?.Error;
    var (status, message) = error switch
    {
        BadPathException e => (400, e.Message),
        NotFoundException e => (404, e.Message),
        _ => (500, "Something went wrong."), // never echo internals
    };
    context.Response.StatusCode = status;
    await context.Response.WriteAsJsonAsync(new { error = message });
}));

// Handlers parse input, call one service and return; the rules live in the service and stores.
static int? Number(string? value) => int.TryParse(value, out var n) ? n : null; // junk means "not given", never an error page

app.MapGet("/api/images", (string? path, string? page, string? pageSize, string? token, string? q, ImageService service, CancellationToken ct) =>
    service.ListAsync(path, Number(page), Number(pageSize), token, q, ct));

app.MapGet("/api/images/item", (string? id, ImageService service, CancellationToken ct) => service.ItemAsync(id, ct));

app.MapGet("/api/images/file", (string? path, IImageStore store) =>
{
    if (store is not IFileSource files) throw new NotFoundException("This storage provider hands out direct URLs instead.");
    var opened = files.Open(PathRules.Normalize(path));
    // Range, ETag, If-None-Match, 206/304/416 are handled by the framework.
    return Results.Stream(opened.Content, opened.ContentType, entityTag: new Microsoft.Net.Http.Headers.EntityTagHeaderValue(opened.ETag), enableRangeProcessing: true);
});

app.Run();

public partial class Program;
