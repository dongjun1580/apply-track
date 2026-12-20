package com.applytrack.files.application;

import java.io.InputStream;

public interface FileStorage {
    IncomingFile receive(InputStream content);

    InputStream openIncoming(IncomingFile incoming);

    void commit(IncomingFile incoming, String storageKey);

    InputStream openStored(String storageKey);

    void discardIncoming(IncomingFile incoming);

    void discardStored(String storageKey);
}
