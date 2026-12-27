use serde_json::{Value, json};
use std::sync::Arc;
use tokio::{
    io::{AsyncBufReadExt, BufReader},
    sync::Mutex,
};
use wacore::{
    proto_helpers::MessageExt,
    types::events::{Event, EventKind},
};
use whatsapp_rust::{bot::MessageContext, features::PresencePolicy, prelude::*};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let input = Arc::new(Mutex::new(BufReader::new(tokio::io::stdin()).lines()));
    let path = std::env::var("WA_DB")?;
    let bot=Bot::builder().with_backend(SqliteStore::open(&path).await?)
      .skip_history_sync().with_presence_policy(PresencePolicy::Manual)
      .on_event_for(&[EventKind::Messages,EventKind::Connected,EventKind::PairingQrCode,EventKind::LoggedOut,EventKind::Disconnected],move |event,client|{
        let input=input.clone();
        async move {
          match &*event {
            Event::PairingQrCode(qr)=>{
              if let Ok(code)=qrcode::QrCode::new(qr.code.as_bytes()){
                println!("{}",json!({"qr":code.render::<qrcode::render::svg::Color>().build()}));
              }
            }
            Event::Connected(_)=>println!("{}",json!({"connected":true,"number":client.pn().map(|j|j.user.to_string())})),
            Event::Messages(batch)=>for m in batch {
              let ctx=MessageContext::from_inbound(m,client.clone());
              let src=&ctx.info.source;
              if src.is_from_me || src.is_group || !(src.chat.is_pn() || src.chat.is_lid()) {continue}
              let Some(text)=m.message.text_content() else {continue};
              let Some(sender)=std::iter::once(&src.sender).chain(src.sender_alt.iter()).find(|j|j.is_pn()) else {continue};
              let mut lines=input.lock().await;
              println!("{}",json!({"phone":sender.user.to_string(),"id":ctx.info.id.to_string(),"text":text}));
              let Ok(Some(line))=lines.next_line().await else {std::process::exit(1)};
              if let Ok(Value::String(reply))=serde_json::from_str(&line){
                if ctx.reply(reply).await.is_err(){eprintln!("WhatsApp reply failed")}
              }
            },
            _=>println!("{}",json!({"connected":false}))
          }
        }
      }).build().await?;
    bot.run().await;
    Ok(())
}
