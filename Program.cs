using Microsoft.EntityFrameworkCore;
using TravelViet.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<TravelVietDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.AddMemoryCache();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReactApp", policy =>
    {
        policy.WithOrigins("http://localhost:5173", "http://localhost:3000")
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

builder.Services.AddHttpClient();
builder.Services.AddControllers();
builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();
app.UseStaticFiles(); // Phục vụ file ảnh tĩnh trong wwwroot/uploads
app.UseCors("AllowReactApp");
app.UseAuthorization();
app.MapControllers();

app.Run();