using System.Net.Http.Headers;
using Characterdle.Server.Features.Admin;
using Characterdle.Server.Features.Announcements;
using Characterdle.Server.Features.BugReports;
using Characterdle.Server.Configuration;
using Characterdle.Server.Features.Billing;
using Characterdle.Server.Features.GameComments;
using Characterdle.Server.Features.EpisodeLadder;
using Characterdle.Server.Features.Leaderboard;
using Characterdle.Server.Features.Premium;
using Characterdle.Server.Features.Profile;
using Characterdle.Server.Features.UniverseGames;
using Characterdle.Server.Infrastructure.Auth;
using Characterdle.Server.Infrastructure.Logging;
using Microsoft.Extensions.Options;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Logging.AddConsole();
builder.Logging.AddDebug();

var renderPort = Environment.GetEnvironmentVariable("PORT");

if (int.TryParse(renderPort, out var parsedRenderPort)
    && parsedRenderPort > 0
    && string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{parsedRenderPort}");
}

// Add services to the container.

// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddHttpContextAccessor();
builder.Services.Configure<ClientAppOptions>(builder.Configuration.GetSection(ClientAppOptions.SectionName));
builder.Services.Configure<SchedulingOptions>(builder.Configuration.GetSection(SchedulingOptions.SectionName));
builder.Services.Configure<StripeOptions>(builder.Configuration.GetSection(StripeOptions.SectionName));
builder.Services.Configure<SupabaseOptions>(builder.Configuration.GetSection(SupabaseOptions.SectionName));

var clientAppOptions = builder.Configuration.GetSection(ClientAppOptions.SectionName).Get<ClientAppOptions>() ?? new();
var allowedOrigins = clientAppOptions.AllowedOrigins
    .Where(static origin => !string.IsNullOrWhiteSpace(origin))
    .Select(static origin => origin.Trim().TrimEnd('/'))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("ClientApp", policy =>
    {
        if (allowedOrigins.Length == 0)
        {
            return;
        }

        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var supabaseConnectionString = builder.Configuration.GetConnectionString("Supabase");
var supabaseOptions = builder.Configuration.GetSection(SupabaseOptions.SectionName).Get<SupabaseOptions>() ?? new();
var stripeOptions = builder.Configuration.GetSection(StripeOptions.SectionName).Get<StripeOptions>() ?? new();

if (builder.Environment.IsDevelopment())
{
    EnsureLocalDevelopmentUsesNonProductionServices(supabaseConnectionString, supabaseOptions, stripeOptions);
}

if (string.IsNullOrWhiteSpace(supabaseConnectionString))
{
    throw new InvalidOperationException(
        "Connection string 'Supabase' is not configured. Set it with dotnet user-secrets for local development.");
}

if (string.IsNullOrWhiteSpace(supabaseOptions.Url) || string.IsNullOrWhiteSpace(supabaseOptions.PublishableKey))
{
    throw new InvalidOperationException(
        "Supabase URL and publishable key must be configured in appsettings.");
}

builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(supabaseConnectionString));
builder.Services.AddSingleton(UniverseCatalog.CreateDefault());
builder.Services.AddScoped<IUniverseGameRepository, SupabaseUniverseGameRepository>();
builder.Services.AddScoped<ILeaderboardRepository, LeaderboardRepository>();
builder.Services.AddScoped<IEpisodeLadderLeaderboardRepository, EpisodeLadderLeaderboardRepository>();
builder.Services.AddScoped<IGameCommentRepository, GameCommentRepository>();
builder.Services.AddScoped<IEpisodeLadderRepository, EpisodeLadderRepository>();
builder.Services.AddSingleton<EpisodeLadderPuzzleCache>();
builder.Services.AddDataProtection();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<RandomLadderSession>();
builder.Services.AddScoped<IAnnouncementRepository, AnnouncementRepository>();
builder.Services.AddSingleton<AnnouncementCommentLimiter>();
builder.Services.AddKeyedSingleton<AnnouncementCommentLimiter>("bug-reports");
builder.Services.AddScoped<IBugReportRepository, BugReportRepository>();
builder.Services.AddSingleton<AnnouncementImageLimiter>();
builder.Services.AddHttpClient<IAnnouncementImageStorage, SupabaseAnnouncementImageStorage>(client =>
{
    client.BaseAddress = new Uri(supabaseOptions.Url);
    client.Timeout = TimeSpan.FromSeconds(45);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<IAdminDashboardRepository, AdminDashboardRepository>();
builder.Services.AddScoped<IAdminCommentsRepository, AdminCommentsRepository>();
builder.Services.AddScoped<IAdminPuzzleTools, AdminPuzzleTools>();
builder.Services.AddScoped<IAdminPlayersRepository, AdminPlayersRepository>();
builder.Services.AddScoped<IAdminPlayerDetailsRepository, AdminPlayerDetailsRepository>();
builder.Services.AddScoped<IPlayerModerationRepository, PlayerModerationRepository>();
builder.Services.AddScoped<ILeaderboardViewerResolver, LeaderboardViewerResolver>();
builder.Services.AddScoped<IAdminCatalogRepository, AdminCatalogRepository>();
builder.Services.AddScoped<IAdminCatalogCreator, AdminCatalogCreator>();
builder.Services.AddHttpClient<IAdminPortraitStorage, SupabaseAdminPortraitStorage>(client =>
{
    client.BaseAddress = new Uri(supabaseOptions.Url);
    client.Timeout = TimeSpan.FromSeconds(45);
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<IBillingRepository, BillingRepository>();
builder.Services.AddScoped<IPremiumRepository, PremiumRepository>();
builder.Services.AddScoped<IPremiumStreakSaverService, PremiumStreakSaverService>();
builder.Services.AddScoped<IProfileRepository, ProfileRepository>();
builder.Services.AddScoped<IAccountDeletionGuard, DefaultAccountDeletionGuard>();
builder.Services.AddScoped<ICurrentSupabaseUserAccessor, CurrentSupabaseUserAccessor>();
builder.Services.AddSingleton<StripeBillingService>();
builder.Services.AddSingleton<UniverseGameScheduler>();
builder.Services.AddHttpClient<SupabaseAuthClient>(client =>
{
    client.BaseAddress = new Uri(supabaseOptions.Url);
    client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
    client.DefaultRequestHeaders.Add("apikey", supabaseOptions.PublishableKey);
});
builder.Services.AddHttpClient<SupabaseAdminAuthClient>(client =>
{
    client.BaseAddress = new Uri(supabaseOptions.Url);
    client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
    if (!string.IsNullOrWhiteSpace(supabaseOptions.ServiceRoleKey))
    {
        client.DefaultRequestHeaders.Add("apikey", supabaseOptions.ServiceRoleKey);
    }
});
builder.Services.AddHostedService<UniverseGameScheduleService>();

var app = builder.Build();
var dataSource = app.Services.GetRequiredService<NpgsqlDataSource>();
await UniverseGamePlaySchemaInitializer.EnsureSchemaAsync(dataSource, CancellationToken.None);

if (args.Length > 0 && string.Equals(args[0], "run-scheduled-games", StringComparison.OrdinalIgnoreCase))
{
    var scheduler = app.Services.GetRequiredService<UniverseGameScheduler>();
    await scheduler.RunOnceAsync(CancellationToken.None);
    Console.WriteLine("Scheduled universe game generation completed.");
    return;
}

app.UseDefaultFiles();
app.MapStaticAssets();
app.UseExceptionHandler();
app.UseMiddleware<ApiRequestLoggingMiddleware>();
app.UseCors("ClientApp");

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

//app.UseHttpsRedirection();

app.MapGet("/api/status", () => Results.Ok(new
{
    name = "Characterdle",
    status = "Ready"
}));
app.MapGet("/api/client-config", (HttpContext httpContext, IOptions<SupabaseOptions> options) =>
{
    httpContext.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate";

    return Results.Json(new
    {
        apiBaseUrl = clientAppOptions.ApiBaseUrl,
        supabasePublishableKey = options.Value.PublishableKey,
        supabaseUrl = options.Value.Url,
    });
})
    .ExcludeFromDescription();
app.MapUniverseGameEndpoints();
app.MapLeaderboardEndpoints();
app.MapEpisodeLadderLeaderboardEndpoints();
app.MapGameCommentEndpoints();
app.MapEpisodeLadderEndpoints();
app.MapAnnouncementEndpoints();
app.MapBillingEndpoints();
app.MapPremiumEndpoints();
app.MapProfileEndpoints();

app.MapFallbackToFile("/index.html");

app.Run();

static void EnsureLocalDevelopmentUsesNonProductionServices(
    string? supabaseConnectionString,
    SupabaseOptions supabaseOptions,
    StripeOptions stripeOptions)
{
    const string productionSupabaseProjectReference = "lvdybelcnbrrkwwktbys";

    if ((supabaseConnectionString?.Contains(productionSupabaseProjectReference, StringComparison.OrdinalIgnoreCase) ?? false)
        || supabaseOptions.Url.Contains(productionSupabaseProjectReference, StringComparison.OrdinalIgnoreCase))
    {
        throw new InvalidOperationException(
            "Local Development is blocked from using the production Supabase project. Configure staging values with dotnet user-secrets.");
    }

    if (stripeOptions.SecretKey.StartsWith("sk_live_", StringComparison.Ordinal))
    {
        throw new InvalidOperationException(
            "Local Development is blocked from using a live Stripe key. Configure Stripe test-mode values with dotnet user-secrets.");
    }
}
