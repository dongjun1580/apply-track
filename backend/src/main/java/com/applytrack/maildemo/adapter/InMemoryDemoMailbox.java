package com.applytrack.maildemo.adapter;

import com.applytrack.maildemo.application.DemoMailbox;
import com.applytrack.maildemo.application.MailDemo.Inbox;
import com.applytrack.maildemo.application.MailDemo.Message;
import com.applytrack.maildemo.application.MailDemo.Result;
import com.applytrack.maildemo.application.MailDemo.Status;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.UnaryOperator;
import org.springframework.stereotype.Component;

@Component
public final class InMemoryDemoMailbox implements DemoMailbox {
    private final ConcurrentHashMap<UUID, Inbox> inboxes = new ConcurrentHashMap<>();

    @Override
    public List<UUID> connectedOwners() {
        return List.copyOf(inboxes.keySet());
    }

    @Override
    public Inbox read(UUID owner) {
        return inboxes.getOrDefault(owner, Inbox.disconnected());
    }

    @Override
    public Inbox update(UUID owner, UnaryOperator<Inbox> change) {
        Inbox updated = inboxes.compute(owner, (key, previous) -> {
            Inbox next = change.apply(previous == null ? Inbox.disconnected() : previous);
            return next.connected() ? next : null;
        });
        return updated == null ? Inbox.disconnected() : updated;
    }

    @Override
    public List<Message> samples() {
        return List.of(
                new Message("1", "서류 전형에 합격하셨습니다.", Result.PASSED, Status.PENDING),
                new Message("2", "면접 전형에 불합격하셨습니다.", Result.FAILED, Status.PENDING),
                new Message("3", "전형 결과를 홈페이지에서 확인해 주세요.", Result.LOOKUP, Status.PENDING),
                new Message("4", "면접 일정을 안내드립니다.", Result.UNKNOWN, Status.PENDING)
        );
    }
}
