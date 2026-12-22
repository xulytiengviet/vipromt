//! Export validated, allocation-free Sigil kernels through the original LLVM frontend.
//! The build calls sigil-compiler --lib first to enforce the full semantic checks.
use inkwell::context::Context;
use sigil_compiler::{codegen::CodeGen, hash, lexer, parser};
use std::{env, fs};
fn main() {
    let path = env::args().nth(1).expect("behavior path");
    let src = fs::read_to_string(path).unwrap();
    let tokens = lexer::lex(&src).expect("lexer");
    let b = parser::parse(&tokens, &src).expect("behavior");
    assert_eq!(b.hash, hash::compute_contract_hash(&b.contract));
    let ctx = Context::create();
    let mut cg = CodeGen::new_default(&ctx, &b.name);
    cg.compile_as_function(&b, &b.name).expect("codegen");
    cg.module.verify().expect("LLVM verification");
    print!("{}", cg.dump_ir());
}
