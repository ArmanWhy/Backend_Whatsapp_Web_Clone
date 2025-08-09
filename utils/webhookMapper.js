function mapWebhookToChat(payload) {
  try {
    const changeValue = payload?.metaData?.entry?.[0]?.changes?.[0]?.value || {};
    const yourNumber = changeValue.metadata?.display_phone_number || null;
    const contact = changeValue.contacts?.[0] || {};
    const wa_id = contact?.wa_id || null;

    const message = changeValue.messages?.[0] || {};
    const statusObj = changeValue.statuses?.[0] || null;

    // Convert UNIX timestamp (string) to Date
    const timestamp = message?.timestamp ? new Date(Number(message.timestamp) * 1000) : null;

    // Get message text
    let body = "";
    if (message?.type === "text") {
      body = message?.text?.body || "";
    }
    console.log("=== mapWebhookToChat debug ===");
    console.log("yourNumber:", yourNumber);
    console.log("message.from:", message.from);
    console.log("contacts array length:", changeValue.contacts?.length || 0);
    console.log("contact.profile.name:", contact?.profile?.name)

    console.log("yourNumber:", yourNumber);
    console.log("message.from:", message.from);
    console.log("contact.profile.name:", contact?.profile?.name);

    // Fix display name:
    let contactName = "Unknown";
if (contact?.profile?.name) {
  contactName = contact.profile.name; // Always use WhatsApp profile name first
} else if (message.from && yourNumber && message.from.trim() === yourNumber.trim()) {
  contactName = "You"; // Only label your own messages as "You"
} else if (message.from) {
  contactName = message.from; // Fallback to phone number
}

    console.log("Determined contactName:", contactName);

    return {
      wa_id,
      contactName,
      latestMessage: body,
      timestamp,
      unreadCount: 0,
      messages: [
        {
          id: message?.id || null,
          from: message?.from || null,
          type: message?.type || null,
          body,
          timestamp,
          status: statusObj?.status || "sent",
        },
      ],
    };
  } catch (error) {
    console.error("Failed to map webhook to chat:", error.message);
    return null;
  }
}

export default mapWebhookToChat;