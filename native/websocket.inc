// Included after Client/Api definitions; uses the patched Cronet WebSocket ABI.
struct WsCallbacks {
  void (*open)(Ptr, Ptr, const char*);
  void (*message)(Ptr, Ptr, int, Ptr, U64);
  void (*close)(Ptr, Ptr, int, uint16_t, const char*);
  void (*error)(Ptr, Ptr, int, const char*);
};
struct WsEvent { int kind, code = 0; std::string text; std::vector<unsigned char> bytes; };
struct Ws {
  Ptr handle = nullptr;
  napi_threadsafe_function tsfn = nullptr;
  napi_ref owner = nullptr;
  Ptr (*create)(Ptr, const WsCallbacks*, Ptr);
  int (*connect)(Ptr, const char*, const char*, const char*, const char*);
  int (*send)(Ptr, int, const void*, U64);
  int (*close)(Ptr, uint16_t, const char*);
  void (*destroy)(Ptr);
  WsCallbacks callbacks;
};
static void ws_emit(Ptr context, WsEvent* event) {
  auto* ws = static_cast<Ws*>(context);
  if (napi_call_threadsafe_function(ws->tsfn, event, napi_tsfn_nonblocking) != napi_ok) delete event;
}
static void ws_call(napi_env env, napi_value callback, void*, void* data) {
  auto* e = static_cast<WsEvent*>(data);
  if (env) {
    napi_value event, value, undefined, ignored; void* copy;
    napi_create_object(env, &event);
    napi_create_int32(env, e->kind, &value); napi_set_named_property(env, event, "kind", value);
    napi_create_int32(env, e->code, &value); napi_set_named_property(env, event, "code", value);
    napi_create_string_utf8(env, e->text.data(), e->text.size(), &value); napi_set_named_property(env, event, "text", value);
    napi_create_buffer_copy(env, e->bytes.size(), e->bytes.data(), &copy, &value); napi_set_named_property(env, event, "data", value);
    napi_get_undefined(env, &undefined); napi_call_function(env, undefined, callback, 1, &event, &ignored);
  }
  delete e;
}
static void ws_release(napi_env env, Ws* ws) {
  if (ws->handle) { ws->destroy(ws->handle); ws->handle = nullptr; }
  if (ws->tsfn) { napi_release_threadsafe_function(ws->tsfn, napi_tsfn_release); ws->tsfn = nullptr; }
  if (ws->owner) { napi_delete_reference(env, ws->owner); ws->owner = nullptr; }
}
static std::string ws_string(napi_env env, napi_value value) {
  size_t size = 0; napi_get_value_string_utf8(env, value, nullptr, 0, &size);
  std::vector<char> bytes(size + 1); napi_get_value_string_utf8(env, value, bytes.data(), bytes.size(), &size);
  return std::string(bytes.data(), size);
}
static napi_value ws_create(napi_env env, napi_callback_info info) {
  size_t argc = 2; napi_value argv[2]; napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  Client* c = nullptr; napi_get_value_external(env, argv[0], reinterpret_cast<void**>(&c));
  if (!c || c->closed) { napi_throw_error(env, nullptr, "Client is closed"); return nullptr; }
  auto* ws = new Ws();
#define WS_LOAD(name, symbol) ws->name = reinterpret_cast<decltype(ws->name)>(dlsym(c->api.lib, "Cronet_WebSocket_" symbol))
  WS_LOAD(create, "Create"); WS_LOAD(connect, "Connect"); WS_LOAD(send, "Send"); WS_LOAD(close, "Close"); WS_LOAD(destroy, "Destroy");
#undef WS_LOAD
  if (!ws->create || !ws->connect || !ws->send || !ws->close || !ws->destroy) { delete ws; napi_throw_error(env, nullptr, "Cronet WebSocket extension is unavailable"); return nullptr; }
  napi_value name; napi_create_string_utf8(env, "hitcronet.websocket", NAPI_AUTO_LENGTH, &name);
  napi_create_threadsafe_function(env, argv[1], nullptr, name, 0, 1, nullptr, nullptr, nullptr, ws_call, &ws->tsfn);
  napi_create_reference(env, argv[0], 1, &ws->owner);
  ws->callbacks = {
    [](Ptr, Ptr context, const char* protocol) { auto* e = new WsEvent{0}; e->text = protocol ? protocol : ""; ws_emit(context, e); },
    [](Ptr, Ptr context, int kind, Ptr data, U64 size) { auto* e = new WsEvent{kind == 1 ? 1 : 2}; if (size) e->bytes.assign(static_cast<unsigned char*>(data), static_cast<unsigned char*>(data) + size); ws_emit(context, e); },
    [](Ptr, Ptr context, int, uint16_t code, const char* reason) { auto* e = new WsEvent{3}; e->code = code; e->text = reason ? reason : ""; ws_emit(context, e); },
    [](Ptr, Ptr context, int code, const char* message) { auto* e = new WsEvent{4}; e->code = code; e->text = message ? message : "WebSocket failed"; ws_emit(context, e); }
  };
  ws->handle = ws->create(c->engine, &ws->callbacks, ws);
  if (!ws->handle) { ws_release(env, ws); delete ws; napi_throw_error(env, nullptr, "Cannot allocate Cronet WebSocket"); return nullptr; }
  napi_value result; napi_create_external(env, ws, [](napi_env env, void* data, void*) { auto* ws = static_cast<Ws*>(data); ws_release(env, ws); delete ws; }, nullptr, &result);
  return result;
}
static napi_value ws_action(napi_env env, napi_callback_info info) {
  size_t argc = 6; napi_value argv[6]; napi_get_cb_info(env, info, &argc, argv, nullptr, nullptr);
  Ws* ws = nullptr; napi_get_value_external(env, argv[0], reinterpret_cast<void**>(&ws));
  auto action = ws_string(env, argv[1]); int code = 0;
  if (action == "destroy") ws_release(env, ws);
  else if (!ws->handle) { napi_throw_error(env, nullptr, "WebSocket is closed"); return nullptr; }
  else if (action == "connect") {
    auto url = ws_string(env, argv[2]), protocols = ws_string(env, argv[3]), origin = ws_string(env, argv[4]), headers = ws_string(env, argv[5]);
    code = ws->connect(ws->handle, url.c_str(), protocols.c_str(), origin.empty() ? nullptr : origin.c_str(), headers.c_str());
  } else if (action == "send") {
    int32_t kind; void* bytes; size_t size;
    napi_get_value_int32(env, argv[2], &kind); napi_get_buffer_info(env, argv[3], &bytes, &size);
    code = ws->send(ws->handle, kind, bytes, size);
  } else if (action == "close") {
    uint32_t status; napi_get_value_uint32(env, argv[2], &status); auto reason = ws_string(env, argv[3]);
    code = ws->close(ws->handle, static_cast<uint16_t>(status), reason.c_str());
  }
  if (code) { napi_throw_error(env, nullptr, "Cronet WebSocket operation failed"); return nullptr; }
  napi_value undefined; napi_get_undefined(env, &undefined); return undefined;
}
