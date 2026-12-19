package com.applytrack.applications.application;
import org.junit.jupiter.api.Test;
import java.util.UUID;
import com.applytrack.applications.domain.Deadline;
import static org.assertj.core.api.Assertions.*;
class ApplicationInputTests {
    @Test void normalizesAndKeepsMissingDeadlineUnknown(){
        var in=new ApplicationInput(UUID.randomUUID()," Company "," Title "," ",null,null,null,null);
        assertThat(in.companyName()).isEqualTo("Company");
        assertThat(in.sourceUrl()).isNull();
        assertThat(in.deadline()).isEqualTo(Deadline.unknown());
    }
    @Test void refusesMissingFieldsAndNonHttpLinks(){
        assertThatIllegalArgumentException().isThrownBy(()->new ApplicationInput(null,"C","T",null,null,null,null,null));
        assertThatIllegalArgumentException().isThrownBy(()->new ApplicationInput(UUID.randomUUID(),"C","T","file:///tmp",null,null,null,null));
    }
}
