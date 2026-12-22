// wasm32 adapter for the two no_alloc Sigil functions. No host imports.
typedef unsigned long long u64;
static unsigned char payload[65536], frame[65536];
extern void sigil_vp_frame(const void*, const u64*, const unsigned char*, void*, u64*);
extern void sigil_vp_step(const int*, const int*, const int*, int*);

// The compiler creates a root scope for every call. These kernels never ALLOC.
// No allocator symbol is linked, so a kernel that allocates fails the build.
static int scope;
void *sigil_scope_create(void *parent) { (void)parent; return &scope; }
void sigil_scope_destroy(void *s) { (void)s; }
_Noreturn void abort(void) { __builtin_trap(); }

void *input_buffer(void) { return payload; }
void *output_buffer(void) { return frame; }
int vp_frame(int n, int kind) {
    if (n < 1 || n > 65532 || (kind != '?' && kind != '!')) return 0;
    u64 size = n, written = 0;
    unsigned char flag = kind;
    sigil_vp_frame(payload, &size, &flag, frame, &written);
    return (int)written;
}
int vp_step(int op, int left, int right) {
    if (op!='+' && op!='-' && op!='*' && op!='m' && op!='M') __builtin_trap();
    int result = 0;
    sigil_vp_step(&op, &left, &right, &result);
    return result;
}
