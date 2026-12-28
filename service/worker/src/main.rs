use serde_json::{Value, json};
use std::io::BufRead;
use wacore::{
    proto_helpers::MessageExt,
    types::events::{Event, EventKind},
};
use whatsapp_rust::{bot::MessageContext, features::PresencePolicy, prelude::*};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let path = std::env::var("WA_DB")?;
    let bot=Bot::builder().with_backend(SqliteStore::open(&path).await?)
      .skip_history_sync().with_presence_policy(PresencePolicy::Manual)
      .on_event_for(&[EventKind::Messages,EventKind::Connected,EventKind::PairingQrCode,EventKind::LoggedOut,EventKind::Disconnected],move |event,client|{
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
              println!("{}",json!({"phone":sender.user.to_string(),"chat":src.chat.to_string(),"id":ctx.info.id.to_string(),"text":text}));
            },
            _=>println!("{}",json!({"connected":false}))
          }
        }
      }).build().await?;
    let client = bot.client();
    // Staff may respond long after the incoming event has completed.
    // A blocked stdin read must not keep the runtime alive after logout.
    let (writer, mut reader) = tokio::sync::mpsc::channel(32);
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines().map_while(Result::ok) {
            if writer.blocking_send(line).is_err() {
                break;
            }
        }
    });
    let commands = async {
        while let Some(line) = reader.recv().await {
            let client = client.clone();
            tokio::spawn(async move {
                let Ok(command) = serde_json::from_str::<Value>(&line) else {
                    return;
                };
                let Some(token) = command["token"].as_str() else {
                    return;
                };
                let ok = match (
                    command["chat"].as_str().and_then(|s| s.parse::<Jid>().ok()),
                    command["text"].as_str(),
                    client.pn(),
                ) {
                    (Some(chat), Some(text), Some(pn))
                        if (chat.is_pn() || chat.is_lid())
                            && command["account"].as_str() == Some(pn.user.as_str()) =>
                    {
                        matches!(
                            tokio::time::timeout(
                                std::time::Duration::from_secs(12),
                                client.send_text(chat, text)
                            )
                            .await,
                            Ok(Ok(_))
                        )
                    }
                    _ => false,
                };
                println!("{}", json!({"token":token,"ok":ok}));
            });
        }
    };
    tokio::select! { _ = bot.run() => {}, _ = commands => {} }
    Ok(())
}
