package com.yooeee.fc;

import com.yooeee.fc.config.NexonProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(NexonProperties.class)
public class FcApplication {

    public static void main(String[] args) {
        SpringApplication.run(FcApplication.class, args);
    }
}
