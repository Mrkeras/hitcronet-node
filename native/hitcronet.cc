#include <node_api.h>
#include <dlfcn.h>
#include <algorithm>
#include <atomic>
#include <cstring>
#include <mutex>
#include <unordered_map>
#include <string>
#include <thread>
#include <chrono>
#include <vector>
#include <cstdio>

using Ptr = void*;
using I32 = int32_t;
using U32 = uint32_t;
using U64 = uint64_t;
using B = bool;

using Execute = void (*)(Ptr, Ptr);
using Redirect = void (*)(Ptr, Ptr, Ptr, const char*);
using ResponseStarted = void (*)(Ptr, Ptr, Ptr);
using ReadCompleted = void (*)(Ptr, Ptr, Ptr, Ptr, U64);
using Succeeded = void (*)(Ptr, Ptr, Ptr);
using Failed = void (*)(Ptr, Ptr, Ptr, Ptr);
using Canceled = void (*)(Ptr, Ptr, Ptr);
using UploadLength = int64_t (*)(Ptr);
using UploadRead = void (*)(Ptr, Ptr, Ptr);
using UploadRewind = void (*)(Ptr, Ptr);
using UploadClose = void (*)(Ptr);

struct Api {
  void* lib = nullptr;
#define API(ret, name, args) ret (*name) args = nullptr;
  API(Ptr, Engine_Create, ());
  API(void, Engine_Destroy, (Ptr));
  API(I32, Engine_StartWithParams, (Ptr, Ptr));
  API(I32, Engine_Shutdown, (Ptr));
  API(Ptr, EngineParams_Create, ());
  API(void, EngineParams_Destroy, (Ptr));
  API(void, EngineParams_enable_check_result_set, (Ptr, B));
  API(void, EngineParams_enable_quic_set, (Ptr, B));
  API(void, EngineParams_enable_http2_set, (Ptr, B));
  API(void, EngineParams_enable_brotli_set, (Ptr, B));
  API(void, EngineParams_http_cache_mode_set, (Ptr, I32));
  API(void, EngineParams_user_agent_set, (Ptr, const char*));
  API(Ptr, Executor_CreateWith, (Execute));
  API(void, Executor_Destroy, (Ptr));
  API(void, Runnable_Run, (Ptr));
  API(void, Runnable_Destroy, (Ptr));
  API(Ptr, UrlRequest_Create, ());
  API(void, UrlRequest_Destroy, (Ptr));
  API(I32, UrlRequest_InitWithParams, (Ptr, Ptr, const char*, Ptr, Ptr, Ptr));
  API(I32, UrlRequest_Start, (Ptr));
  API(I32, UrlRequest_FollowRedirect, (Ptr));
  API(I32, UrlRequest_Read, (Ptr, Ptr));
  API(void, UrlRequest_Cancel, (Ptr));
  API(Ptr, UrlRequestParams_Create, ());
  API(void, UrlRequestParams_Destroy, (Ptr));
  API(void, UrlRequestParams_http_method_set, (Ptr, const char*));
  API(void, UrlRequestParams_request_headers_add, (Ptr, Ptr));
  API(Ptr, UrlRequestCallback_CreateWith, (Redirect, ResponseStarted, ReadCompleted, Succeeded, Failed, Canceled));
  API(void, UrlRequestCallback_Destroy, (Ptr));
  API(Ptr, HttpHeader_Create, ());
  API(void, HttpHeader_Destroy, (Ptr));
  API(void, HttpHeader_name_set, (Ptr, const char*));
  API(void, HttpHeader_value_set, (Ptr, const char*));
  API(const char*, UrlResponseInfo_url_get, (Ptr));
  API(I32, UrlResponseInfo_http_status_code_get, (Ptr));
  API(const char*, UrlResponseInfo_http_status_text_get, (Ptr));
  API(U32, UrlResponseInfo_all_headers_list_size, (Ptr));
  API(Ptr, UrlResponseInfo_all_headers_list_at, (Ptr, U32));
  API(const char*, UrlResponseInfo_negotiated_protocol_get, (Ptr));
  API(const char*, HttpHeader_name_get, (Ptr));
  API(const char*, HttpHeader_value_get, (Ptr));
  API(Ptr, Buffer_Create, ());
  API(void, Buffer_Destroy, (Ptr));
  API(void, Buffer_InitWithAlloc, (Ptr, U64));
  API(Ptr, Buffer_GetData, (Ptr));
  API(U64, Buffer_GetSize, (Ptr));
  API(Ptr, UploadDataProvider_CreateWith, (UploadLength, UploadRead, UploadRewind, UploadClose));
  API(void, UploadDataProvider_Destroy, (Ptr));
  API(void, UploadDataSink_OnReadSucceeded, (Ptr, U64, B));
  API(void, UploadDataSink_OnReadError, (Ptr, const char*));
  API(void, UploadDataSink_OnRewindSucceeded, (Ptr));
  API(void, UploadDataSink_OnRewindError, (Ptr, const char*));
  API(void, UrlRequestParams_upload_data_provider_set, (Ptr, Ptr));
  API(void, UrlRequestParams_upload_data_provider_executor_set, (Ptr, Ptr));
  API(void, EngineParams_proxy_rules_set, (Ptr, const char*));
  API(void, EngineParams_skip_cert_verify_set, (Ptr, B));
  API(void, EngineParams_experimental_options_set, (Ptr, const char*));
#undef API
};

static bool load_api(Api& a, const char* path, std::string& error) {
  a.lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
  if (!a.lib) { error = dlerror(); return false; }
#define LOAD(name) do { a.name = reinterpret_cast<decltype(a.name)>(dlsym(a.lib, "Cronet_" #name)); if (!a.name) { error = "missing Cronet_" #name; return false; } } while (0)
  LOAD(Engine_Create); LOAD(Engine_Destroy); LOAD(Engine_StartWithParams); LOAD(Engine_Shutdown);
  LOAD(EngineParams_Create); LOAD(EngineParams_Destroy); LOAD(EngineParams_enable_check_result_set);
  LOAD(EngineParams_enable_quic_set); LOAD(EngineParams_enable_http2_set); LOAD(EngineParams_enable_brotli_set);
  LOAD(EngineParams_http_cache_mode_set); LOAD(EngineParams_user_agent_set); LOAD(Executor_CreateWith);
  LOAD(Executor_Destroy); LOAD(Runnable_Run); LOAD(Runnable_Destroy); LOAD(UrlRequest_Create);
  LOAD(UrlRequest_Destroy); LOAD(UrlRequest_InitWithParams); LOAD(UrlRequest_Start); LOAD(UrlRequest_Read);
  LOAD(UrlRequest_FollowRedirect);
  LOAD(UrlRequest_Cancel); LOAD(UrlRequestParams_Create); LOAD(UrlRequestParams_Destroy);
  LOAD(UrlRequestParams_http_method_set); LOAD(UrlRequestParams_request_headers_add);
  LOAD(UrlRequestCallback_CreateWith); LOAD(UrlRequestCallback_Destroy); LOAD(HttpHeader_Create);
  LOAD(HttpHeader_Destroy); LOAD(HttpHeader_name_set); LOAD(HttpHeader_value_set);
  LOAD(UrlResponseInfo_url_get); LOAD(UrlResponseInfo_http_status_code_get);
  LOAD(UrlResponseInfo_http_status_text_get); LOAD(UrlResponseInfo_all_headers_list_size);
  LOAD(UrlResponseInfo_all_headers_list_at); LOAD(UrlResponseInfo_negotiated_protocol_get);
  LOAD(HttpHeader_name_get); LOAD(HttpHeader_value_get); LOAD(Buffer_Create); LOAD(Buffer_Destroy);
  LOAD(Buffer_InitWithAlloc); LOAD(Buffer_GetData); LOAD(Buffer_GetSize);
  a.UploadDataProvider_CreateWith = reinterpret_cast<decltype(a.UploadDataProvider_CreateWith)>(dlsym(a.lib, "Cronet_UploadDataProvider_CreateWith"));
  a.UploadDataProvider_Destroy = reinterpret_cast<decltype(a.UploadDataProvider_Destroy)>(dlsym(a.lib, "Cronet_UploadDataProvider_Destroy"));
  a.UploadDataSink_OnReadSucceeded = reinterpret_cast<decltype(a.UploadDataSink_OnReadSucceeded)>(dlsym(a.lib, "Cronet_UploadDataSink_OnReadSucceeded"));
  a.UploadDataSink_OnReadError = reinterpret_cast<decltype(a.UploadDataSink_OnReadError)>(dlsym(a.lib, "Cronet_UploadDataSink_OnReadError"));
  a.UploadDataSink_OnRewindSucceeded = reinterpret_cast<decltype(a.UploadDataSink_OnRewindSucceeded)>(dlsym(a.lib, "Cronet_UploadDataSink_OnRewindSucceeded"));
  a.UploadDataSink_OnRewindError = reinterpret_cast<decltype(a.UploadDataSink_OnRewindError)>(dlsym(a.lib, "Cronet_UploadDataSink_OnRewindError"));
  a.UrlRequestParams_upload_data_provider_set = reinterpret_cast<decltype(a.UrlRequestParams_upload_data_provider_set)>(dlsym(a.lib, "Cronet_UrlRequestParams_upload_data_provider_set"));
  a.UrlRequestParams_upload_data_provider_executor_set = reinterpret_cast<decltype(a.UrlRequestParams_upload_data_provider_executor_set)>(dlsym(a.lib, "Cronet_UrlRequestParams_upload_data_provider_executor_set"));
  a.EngineParams_proxy_rules_set = reinterpret_cast<decltype(a.EngineParams_proxy_rules_set)>(dlsym(a.lib, "Cronet_EngineParams_proxy_rules_set"));
  a.EngineParams_skip_cert_verify_set = reinterpret_cast<decltype(a.EngineParams_skip_cert_verify_set)>(dlsym(a.lib, "Cronet_EngineParams_skip_cert_verify_set"));
  a.EngineParams_experimental_options_set = reinterpret_cast<decltype(a.EngineParams_experimental_options_set)>(dlsym(a.lib, "Cronet_EngineParams_experimental_options_set"));
#undef LOAD
  return true;
}

struct Client;
struct Request {
  Client* client;
  Ptr request = nullptr, params = nullptr, callback = nullptr, buffer = nullptr;
  Ptr upload = nullptr;
  bool streaming = false, owned_buffer = false;
  uint32_t stream_id = 0;
  napi_ref owner = nullptr;
  std::vector<void*> callbacks;
  std::string method, url;
  std::vector<std::pair<std::string, std::string>> headers;
  std::vector<unsigned char> body;
  size_t body_offset = 0;
  uint32_t timeout_ms = 0;
  std::atomic<bool> timed_out{false};
  bool follow_redirects = true;
  uint32_t max_redirects = 10;
  uint32_t redirects = 0;
  std::vector<unsigned char> content;
  int status = 0;
  std::string response_url, reason, protocol;
  std::vector<std::pair<std::string, std::string>> response_headers;
  napi_deferred deferred = nullptr;
  napi_threadsafe_function tsfn = nullptr;
  std::atomic<bool> done{false};
  std::string error;
};

struct Client {
  Api api;
  Ptr engine = nullptr, executor = nullptr;
  std::recursive_mutex callback_lock;
  std::mutex lock;
  bool closed = false;
};

static std::mutex global_lock;
static std::unordered_map<Ptr, Client*> executors;
static std::unordered_map<Ptr, Request*> requests;
static std::unordered_map<Ptr, Request*> upload_requests;
static std::unordered_map<uint32_t, Request*> streams;
static std::atomic<uint32_t> next_stream_id{1};
struct Event { Request* request; int kind; };

static bool upload_available(const Api& api) {
  return api.UploadDataProvider_CreateWith && api.UploadDataProvider_Destroy &&
    api.UploadDataSink_OnReadSucceeded && api.UploadDataSink_OnReadError &&
    api.UploadDataSink_OnRewindSucceeded && api.UploadDataSink_OnRewindError &&
    api.UrlRequestParams_upload_data_provider_set && api.UrlRequestParams_upload_data_provider_executor_set;
}

static int64_t upload_length(Ptr provider) {
  std::lock_guard<std::mutex> guard(global_lock);
  auto it = upload_requests.find(provider);
  return it == upload_requests.end() ? 0 : static_cast<int64_t>(it->second->body.size());
}

static void upload_read(Ptr provider, Ptr sink, Ptr buffer) {
  Request* r = nullptr;
  { std::lock_guard<std::mutex> guard(global_lock); auto it = upload_requests.find(provider); if (it != upload_requests.end()) r = it->second; }
  if (!r) return;
  try {
    size_t available = r->body.size() - r->body_offset;
    size_t amount = std::min<size_t>(available, r->client->api.Buffer_GetSize(buffer));
    if (amount) std::memcpy(r->client->api.Buffer_GetData(buffer), r->body.data() + r->body_offset, amount);
    r->body_offset += amount;
    r->client->api.UploadDataSink_OnReadSucceeded(sink, amount, false);
  } catch (...) { r->client->api.UploadDataSink_OnReadError(sink, "Unable to read request body"); }
}

static void upload_rewind(Ptr provider, Ptr sink) {
  std::lock_guard<std::mutex> guard(global_lock);
  auto it = upload_requests.find(provider);
  if (it == upload_requests.end()) return;
  it->second->body_offset = 0;
  it->second->client->api.UploadDataSink_OnRewindSucceeded(sink);
}

static void upload_close(Ptr) {}

static void execute(Ptr executor, Ptr runnable);

static void finish_request(Request* r, const char* error) {
  if (!r || r->done.exchange(true)) return;
  if (error) r->error = error;
  napi_call_threadsafe_function(r->tsfn, new Event{r, 2}, napi_tsfn_blocking);
}

static Request* request_from_callback(Ptr callback) {
  std::lock_guard<std::mutex> guard(global_lock);
  auto it = requests.find(callback);
  return it == requests.end() ? nullptr : it->second;
}

static void response_started(Ptr callback, Ptr, Ptr info) {
  Request* r = request_from_callback(callback);
  if (!r || r->done) return;
  r->status = r->client->api.UrlResponseInfo_http_status_code_get(info);
  r->response_url = r->client->api.UrlResponseInfo_url_get(info) ?: r->url;
  r->reason = r->client->api.UrlResponseInfo_http_status_text_get(info) ?: "";
  r->protocol = r->client->api.UrlResponseInfo_negotiated_protocol_get(info) ?: "";
  U32 count = r->client->api.UrlResponseInfo_all_headers_list_size(info);
  for (U32 i = 0; i < count; ++i) {
    Ptr h = r->client->api.UrlResponseInfo_all_headers_list_at(info, i);
    r->response_headers.emplace_back(r->client->api.HttpHeader_name_get(h) ?: "",
                                     r->client->api.HttpHeader_value_get(h) ?: "");
  }
  r->buffer = r->client->api.Buffer_Create();
  r->client->api.Buffer_InitWithAlloc(r->buffer, 65536);
  r->owned_buffer = true;
  if (r->streaming) {
    napi_call_threadsafe_function(r->tsfn, new Event{r, 0}, napi_tsfn_blocking);
    return;
  }
  r->owned_buffer = false;
  if (r->client->api.UrlRequest_Read(r->request, r->buffer) != 0) finish_request(r, "Cronet UrlRequest_Read failed");
}

static void redirect_received(Ptr callback, Ptr, Ptr, const char* location) {
  Request* r = request_from_callback(callback);
  if (!r || r->done) return;
  if (!r->follow_redirects || r->redirects++ >= r->max_redirects) {
    finish_request(r, "Cronet redirect limit exceeded");
    return;
  }
  if (r->client->api.UrlRequest_FollowRedirect(r->request) != 0) finish_request(r, "Cronet UrlRequest_FollowRedirect failed");
}

static void read_completed(Ptr callback, Ptr, Ptr, Ptr buffer, U64 size) {
  Request* r = request_from_callback(callback);
  if (!r || r->done) return;
  r->buffer = buffer; r->owned_buffer = true;
  U64 capacity = r->client->api.Buffer_GetSize(buffer);
  if (size > capacity) { finish_request(r, "Cronet returned an invalid buffer length"); return; }
  auto* data = static_cast<unsigned char*>(r->client->api.Buffer_GetData(buffer));
  r->content.insert(r->content.end(), data, data + size);
  if (r->streaming) {
    napi_call_threadsafe_function(r->tsfn, new Event{r, 1}, napi_tsfn_blocking);
    return;
  }
  r->owned_buffer = false;
  if (r->client->api.UrlRequest_Read(r->request, buffer) != 0) finish_request(r, "Cronet UrlRequest_Read failed");
}

static void succeeded_callback(Ptr callback, Ptr, Ptr) { finish_request(request_from_callback(callback), nullptr); }
static void failed_callback(Ptr callback, Ptr, Ptr, Ptr error) {
  Request* r = request_from_callback(callback);
  if (!r) return;
  std::string message = "Cronet request failed";
  if (error) message += " (native error)";
  finish_request(r, message.c_str());
}
static void canceled_callback(Ptr callback, Ptr, Ptr) {
  Request* r = request_from_callback(callback);
  if (r) finish_request(r, r->timed_out ? "Cronet request timed out" : "Cronet request canceled");
}

static void execute(Ptr executor, Ptr runnable) {
  Client* c = nullptr;
  {
    std::lock_guard<std::mutex> guard(global_lock);
    auto it = executors.find(executor);
    if (it != executors.end()) c = it->second;
  }
  if (c && runnable) {
    std::lock_guard<std::recursive_mutex> guard(c->callback_lock);
    c->api.Runnable_Run(runnable);
    c->api.Runnable_Destroy(runnable);
  }
}

static napi_value make_error(napi_env env, const char* message) {
  napi_value error;
  napi_create_string_utf8(env, message, NAPI_AUTO_LENGTH, &error);
  napi_value result;
  napi_create_error(env, nullptr, error, &result);
  return result;
}

static napi_value cancel_request(napi_env env, napi_callback_info info) {
  void* data = nullptr;
  napi_get_cb_info(env, info, nullptr, nullptr, nullptr, &data);
  auto* r = static_cast<Request*>(data);
  if (r && !r->done) {
    r->client->api.UrlRequest_Cancel(r->request);
  }
  napi_value undefined;
  napi_get_undefined(env, &undefined);
  return undefined;
}

static void tsfn_call(napi_env env, napi_value callback, void*, void* data) {
  auto* event = static_cast<Event*>(data);
  Request* r = event->request;
  int kind = event->kind;
  delete event;
  std::lock_guard<std::recursive_mutex> guard(r->client->callback_lock);
  if (!env) return;
  if (kind == 1) {
    napi_value chunk, ignored, undefined; void* copy;
    napi_create_buffer_copy(env, r->content.size(), r->content.data(), &copy, &chunk);
    r->content.clear();
    napi_get_undefined(env, &undefined);
    napi_call_function(env, undefined, callback, 1, &chunk, &ignored);
    return;
  }
  if (r->streaming && kind == 2) {
    napi_value value, ignored, undefined;
    if (r->error.empty()) napi_get_null(env, &value);
    else value = make_error(env, r->error.c_str());
    napi_get_undefined(env, &undefined);
    napi_call_function(env, undefined, callback, 1, &value, &ignored);
    // Failures before headers must reject the response promise as well.
    if (!r->status) napi_reject_deferred(env, r->deferred, make_error(env, r->error.c_str()));
  } else if (r->error.empty()) {
    napi_value result, value, body, headers;
    napi_create_object(env, &result);
    napi_create_int32(env, r->status, &value); napi_set_named_property(env, result, "status", value);
    napi_create_string_utf8(env, r->response_url.c_str(), NAPI_AUTO_LENGTH, &value); napi_set_named_property(env, result, "url", value);
    napi_create_string_utf8(env, r->reason.c_str(), NAPI_AUTO_LENGTH, &value); napi_set_named_property(env, result, "reason", value);
    napi_create_string_utf8(env, r->protocol.c_str(), NAPI_AUTO_LENGTH, &value); napi_set_named_property(env, result, "protocol", value);
    napi_create_array_with_length(env, r->response_headers.size(), &headers);
    for (size_t i = 0; i < r->response_headers.size(); ++i) {
      napi_value pair, key, val;
      napi_create_array_with_length(env, 2, &pair);
      napi_create_string_utf8(env, r->response_headers[i].first.c_str(), NAPI_AUTO_LENGTH, &key);
      napi_create_string_utf8(env, r->response_headers[i].second.c_str(), NAPI_AUTO_LENGTH, &val);
      napi_set_element(env, pair, 0, key); napi_set_element(env, pair, 1, val); napi_set_element(env, headers, i, pair);
    }
    napi_set_named_property(env, result, "headers", headers);
    void* copy = nullptr; napi_create_buffer_copy(env, r->content.size(), r->content.data(), &copy, &body);
    napi_set_named_property(env, result, "body", body);
    napi_create_uint32(env, r->stream_id, &value); napi_set_named_property(env, result, "streamId", value);
    napi_resolve_deferred(env, r->deferred, result);
  } else {
    napi_reject_deferred(env, r->deferred, make_error(env, r->error.c_str()));
  }
  if (kind == 0) return;
  napi_release_threadsafe_function(r->tsfn, napi_tsfn_release);
  r->tsfn = nullptr;
  { std::lock_guard<std::mutex> guard(global_lock); requests.erase(r->callback); streams.erase(r->stream_id); }
  if (r->upload) {
    std::lock_guard<std::mutex> guard(global_lock);
    upload_requests.erase(r->upload);
    r->client->api.UploadDataProvider_Destroy(r->upload);
    r->upload = nullptr;
  }
  if (r->owned_buffer && r->buffer) r->client->api.Buffer_Destroy(r->buffer);
  // Cronet owns the buffer after UrlRequest_Read; it is released on the
  // terminal callback. Destroying it here double-frees on some builds.
  r->client->api.UrlRequest_Destroy(r->request);
  r->client->api.UrlRequestParams_Destroy(r->params);
  r->client->api.UrlRequestCallback_Destroy(r->callback);
  napi_delete_reference(env, r->owner);
  delete r;
}

static napi_value create_client(napi_env env, napi_callback_info info) {
  size_t argc = 1; napi_value argv[1]; napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  std::string path;
  if (argc) {
    napi_value value; bool has = false; napi_has_named_property(env, argv[0], "libraryPath", &has);
    if (has) { napi_get_named_property(env, argv[0], "libraryPath", &value); size_t n = 0; napi_get_value_string_utf8(env, value, nullptr, 0, &n); path.resize(n); napi_get_value_string_utf8(env, value, path.data(), n + 1, &n); }
  }
  if (path.empty()) { const char* env_path = std::getenv("HITCRONET_LIBRARY"); if (env_path) path = env_path; }
  if (path.empty()) return make_error(env, "Set HITCRONET_LIBRARY or options.libraryPath to a Cronet library");
  auto* c = new Client(); std::string error;
  if (!load_api(c->api, path.c_str(), error)) { delete c; return make_error(env, error.c_str()); }
  c->engine = c->api.Engine_Create(); Ptr params = c->api.EngineParams_Create();
  c->api.EngineParams_enable_check_result_set(params, false);
  bool enable_quic = true, enable_http2 = true, enable_brotli = true;
  if (argc) {
    bool has = false; napi_value option;
    napi_has_named_property(env, argv[0], "enableQuic", &has); if (has) { napi_get_named_property(env, argv[0], "enableQuic", &option); napi_get_value_bool(env, option, &enable_quic); }
    napi_has_named_property(env, argv[0], "enableHttp2", &has); if (has) { napi_get_named_property(env, argv[0], "enableHttp2", &option); napi_get_value_bool(env, option, &enable_http2); }
    napi_has_named_property(env, argv[0], "enableBrotli", &has); if (has) { napi_get_named_property(env, argv[0], "enableBrotli", &option); napi_get_value_bool(env, option, &enable_brotli); }
  }
  c->api.EngineParams_enable_quic_set(params, enable_quic); c->api.EngineParams_enable_http2_set(params, enable_http2);
  c->api.EngineParams_enable_brotli_set(params, enable_brotli); c->api.EngineParams_http_cache_mode_set(params, 0);
  if (argc) {
    bool has = false; napi_value value;
    napi_has_named_property(env, argv[0], "userAgent", &has);
    if (has) { napi_get_named_property(env, argv[0], "userAgent", &value); size_t n = 0; napi_get_value_string_utf8(env, value, nullptr, 0, &n); std::string ua(n, '\0'); napi_get_value_string_utf8(env, value, ua.data(), n + 1, &n); c->api.EngineParams_user_agent_set(params, ua.c_str()); }
    napi_has_named_property(env, argv[0], "proxy", &has);
    if (has && c->api.EngineParams_proxy_rules_set) { napi_get_named_property(env, argv[0], "proxy", &value); size_t n = 0; napi_get_value_string_utf8(env, value, nullptr, 0, &n); std::string proxy(n, '\0'); napi_get_value_string_utf8(env, value, proxy.data(), n + 1, &n); c->api.EngineParams_proxy_rules_set(params, proxy.c_str()); }
    napi_has_named_property(env, argv[0], "verify", &has);
    if (has && c->api.EngineParams_skip_cert_verify_set) { bool verify = true; napi_get_named_property(env, argv[0], "verify", &value); napi_get_value_bool(env, value, &verify); if (!verify) c->api.EngineParams_skip_cert_verify_set(params, true); }
    napi_has_named_property(env, argv[0], "experimentalOptions", &has);
    if (has && c->api.EngineParams_experimental_options_set) { napi_get_named_property(env, argv[0], "experimentalOptions", &value); size_t n = 0; napi_get_value_string_utf8(env, value, nullptr, 0, &n); std::string options(n, '\0'); napi_get_value_string_utf8(env, value, options.data(), n + 1, &n); c->api.EngineParams_experimental_options_set(params, options.c_str()); }
  }
  I32 code = c->api.Engine_StartWithParams(c->engine, params); c->api.EngineParams_Destroy(params);
  if (code != 0) { c->api.Engine_Destroy(c->engine); delete c; return make_error(env, "Cronet Engine_StartWithParams failed"); }
  c->executor = c->api.Executor_CreateWith(execute);
  if (!c->executor) { c->api.Engine_Shutdown(c->engine); c->api.Engine_Destroy(c->engine); delete c; return make_error(env, "Cronet Executor_CreateWith failed"); }
  { std::lock_guard<std::mutex> guard(global_lock); executors[c->executor] = c; }
  napi_value external; napi_create_external(env, c, [](napi_env, void* data, void*) { auto* c = static_cast<Client*>(data); if (c && !c->closed) { c->api.Engine_Shutdown(c->engine); c->api.Executor_Destroy(c->executor); c->api.Engine_Destroy(c->engine); } if (c) { std::lock_guard<std::mutex> guard(global_lock); executors.erase(c->executor); delete c; } }, nullptr, &external);
  return external;
}

static napi_value request(napi_env env, napi_callback_info info) {
  size_t argc = 2; napi_value argv[2]; napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  Client* c = nullptr; napi_get_value_external(env, argv[0], reinterpret_cast<void**>(&c));
  if (!c || c->closed) { napi_throw_error(env, nullptr, "Client is closed"); return nullptr; }
  auto* r = new Request(); r->client = c;
  napi_create_reference(env, argv[0], 1, &r->owner);
  napi_value value; size_t n;
  napi_get_named_property(env, argv[1], "method", &value); napi_get_value_string_utf8(env, value, nullptr, 0, &n); r->method.resize(n); napi_get_value_string_utf8(env, value, r->method.data(), n + 1, &n);
  napi_get_named_property(env, argv[1], "url", &value); napi_get_value_string_utf8(env, value, nullptr, 0, &n); r->url.resize(n); napi_get_value_string_utf8(env, value, r->url.data(), n + 1, &n);
  bool has_body = false; napi_has_named_property(env, argv[1], "body", &has_body);
  if (has_body) {
    napi_get_named_property(env, argv[1], "body", &value);
    void* data = nullptr; size_t length = 0;
    if (napi_get_buffer_info(env, value, &data, &length) == napi_ok) r->body.assign(static_cast<unsigned char*>(data), static_cast<unsigned char*>(data) + length);
    else { napi_get_value_string_utf8(env, value, nullptr, 0, &length); r->body.resize(length); napi_get_value_string_utf8(env, value, reinterpret_cast<char*>(r->body.data()), length + 1, &length); }
  }
  bool has_timeout = false; napi_has_named_property(env, argv[1], "timeout", &has_timeout);
  if (has_timeout) { napi_get_named_property(env, argv[1], "timeout", &value); double timeout = 0; napi_get_value_double(env, value, &timeout); if (timeout > 0) r->timeout_ms = static_cast<uint32_t>(timeout); }
  bool has_follow = false; napi_has_named_property(env, argv[1], "followRedirects", &has_follow);
  if (has_follow) { napi_get_named_property(env, argv[1], "followRedirects", &value); napi_get_value_bool(env, value, &r->follow_redirects); }
  bool has_max_redirects = false; napi_has_named_property(env, argv[1], "maxRedirects", &has_max_redirects);
  if (has_max_redirects) { napi_get_named_property(env, argv[1], "maxRedirects", &value); uint32_t max = 10; napi_get_value_uint32(env, value, &max); r->max_redirects = max; }
  bool has_headers = false;
  napi_has_named_property(env, argv[1], "headers", &has_headers);
  if (has_headers) {
    napi_get_named_property(env, argv[1], "headers", &value);
    bool is_array = false; napi_is_array(env, value, &is_array);
    if (is_array) {
      uint32_t length = 0; napi_get_array_length(env, value, &length);
      for (uint32_t i = 0; i < length; ++i) {
        napi_value pair, key, val; napi_get_element(env, value, i, &pair);
        napi_get_element(env, pair, 0, &key); napi_get_element(env, pair, 1, &val);
        size_t kn = 0, vn = 0; napi_get_value_string_utf8(env, key, nullptr, 0, &kn); napi_get_value_string_utf8(env, val, nullptr, 0, &vn);
        std::string k(kn, '\0'), v(vn, '\0'); napi_get_value_string_utf8(env, key, k.data(), kn + 1, &kn); napi_get_value_string_utf8(env, val, v.data(), vn + 1, &vn); r->headers.emplace_back(std::move(k), std::move(v));
      }
    } else {
      napi_value names; napi_get_property_names(env, value, &names); uint32_t length = 0; napi_get_array_length(env, names, &length);
      for (uint32_t i = 0; i < length; ++i) {
        napi_value key, val; napi_get_element(env, names, i, &key); napi_get_property(env, value, key, &val);
        size_t kn = 0, vn = 0; napi_get_value_string_utf8(env, key, nullptr, 0, &kn); napi_get_value_string_utf8(env, val, nullptr, 0, &vn);
        std::string k(kn, '\0'), v(vn, '\0'); napi_get_value_string_utf8(env, key, k.data(), kn + 1, &kn); napi_get_value_string_utf8(env, val, v.data(), vn + 1, &vn); r->headers.emplace_back(std::move(k), std::move(v));
      }
    }
  }
  napi_value promise; napi_create_promise(env, &r->deferred, &promise);
  napi_value cancel; napi_create_function(env, "cancel", NAPI_AUTO_LENGTH, cancel_request, r, &cancel);
  napi_set_named_property(env, promise, "cancel", cancel);
  napi_value name; napi_create_string_utf8(env, "hitcronet.request", NAPI_AUTO_LENGTH, &name);
  napi_value on_event = nullptr; bool has_event = false;
  napi_has_named_property(env, argv[1], "onEvent", &has_event);
  if (has_event) {
    napi_get_named_property(env, argv[1], "onEvent", &on_event);
    r->streaming = true; r->stream_id = next_stream_id++;
    std::lock_guard<std::mutex> guard(global_lock); streams[r->stream_id] = r;
  }
  napi_create_threadsafe_function(env, on_event, nullptr, name, 0, 1, nullptr, nullptr, nullptr, tsfn_call, &r->tsfn);
  r->request = c->api.UrlRequest_Create(); r->params = c->api.UrlRequestParams_Create();
  c->api.UrlRequestParams_http_method_set(r->params, r->method.c_str());
  for (const auto& entry : r->headers) {
    Ptr header = c->api.HttpHeader_Create();
    c->api.HttpHeader_name_set(header, entry.first.c_str()); c->api.HttpHeader_value_set(header, entry.second.c_str());
    c->api.UrlRequestParams_request_headers_add(r->params, header); c->api.HttpHeader_Destroy(header);
  }
  r->callback = c->api.UrlRequestCallback_CreateWith(redirect_received, response_started, read_completed, succeeded_callback, failed_callback, canceled_callback);
  { std::lock_guard<std::mutex> guard(global_lock); requests[r->callback] = r; }
  if (!r->body.empty()) {
    if (!upload_available(c->api)) { finish_request(r, "This Cronet library does not export upload APIs"); return promise; }
    r->upload = c->api.UploadDataProvider_CreateWith(upload_length, upload_read, upload_rewind, upload_close);
    { std::lock_guard<std::mutex> guard(global_lock); upload_requests[r->upload] = r; }
    c->api.UrlRequestParams_upload_data_provider_set(r->params, r->upload);
    c->api.UrlRequestParams_upload_data_provider_executor_set(r->params, c->executor);
  }
  if (c->api.UrlRequest_InitWithParams(r->request, c->engine, r->url.c_str(), r->params, r->callback, c->executor) != 0 ||
      c->api.UrlRequest_Start(r->request) != 0) finish_request(r, "Cronet UrlRequest_Start failed");
  if (r->timeout_ms) {
    Ptr callback_key = r->callback;
    std::thread([callback_key, timeout = r->timeout_ms] {
      std::this_thread::sleep_for(std::chrono::milliseconds(timeout));
      std::lock_guard<std::mutex> guard(global_lock);
      auto it = requests.find(callback_key);
      if (it != requests.end() && !it->second->done) {
        it->second->timed_out = true;
        it->second->client->api.UrlRequest_Cancel(it->second->request);
      }
    }).detach();
  }
  return promise;
}

static napi_value stream_control(napi_env env, napi_callback_info info) {
  size_t argc = 2; napi_value argv[2]; napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  uint32_t id = 0; bool cancel = false;
  napi_get_value_uint32(env, argv[0], &id);
  if (argc > 1) napi_get_value_bool(env, argv[1], &cancel);
  Request* r = nullptr;
  { std::lock_guard<std::mutex> guard(global_lock); auto it = streams.find(id); if (it != streams.end()) r = it->second; }
  if (r) {
    std::lock_guard<std::recursive_mutex> guard(r->client->callback_lock);
    if (!r->done) {
      if (cancel) r->client->api.UrlRequest_Cancel(r->request);
      else if (r->owned_buffer) {
        r->owned_buffer = false;
        if (r->client->api.UrlRequest_Read(r->request, r->buffer) != 0) finish_request(r, "Cronet UrlRequest_Read failed");
      }
    }
  }
  napi_value undefined; napi_get_undefined(env, &undefined); return undefined;
}

static napi_value close_client(napi_env env, napi_callback_info info) {
  size_t argc = 1; napi_value argv[1]; napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  Client* c = nullptr; napi_get_value_external(env, argv[0], reinterpret_cast<void**>(&c));
  if (c && !c->closed) { c->closed = true; c->api.Engine_Shutdown(c->engine); c->api.Executor_Destroy(c->executor); c->api.Engine_Destroy(c->engine); std::lock_guard<std::mutex> guard(global_lock); executors.erase(c->executor); }
  napi_value undefined; napi_get_undefined(env, &undefined); return undefined;
}

#include "websocket.inc"

static napi_value init(napi_env env, napi_value exports) {
  napi_property_descriptor props[] = {
    {"wsCreate", nullptr, ws_create, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"wsAction", nullptr, ws_action, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"createClient", nullptr, create_client, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"request", nullptr, request, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"streamControl", nullptr, stream_control, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"close", nullptr, close_client, nullptr, nullptr, nullptr, napi_default, nullptr},
  };
  napi_define_properties(env, exports, 6, props); return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
