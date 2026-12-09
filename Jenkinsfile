
def deployEnvironment(String namespace, String hostPort) {

    withEnv([
        "TARGET_NS=${namespace}",
        "HOST_PORT=${hostPort}"
    ]) {

        sh '''
            set -euo pipefail

            echo "Deploying to $TARGET_NS"

            # Create namespace
            kubectl create namespace "$TARGET_NS" \
              --dry-run=client -o yaml | kubectl apply -f -

            # Prepare ConfigMap, Secret, PVC and MySQL
            for file in configmap.yml secret.yml pvc.yml mysql.yml
            do
                sed "s|__NAMESPACE__|$TARGET_NS|g" \
                    "k8s/$file" | kubectl apply -f -
            done

            # Wait for MySQL
            kubectl rollout status deployment/mysql \
                -n "$TARGET_NS" --timeout=240s

            # Create Service if it does not exist
            if ! kubectl get svc "$SERVICE_NAME" \
                -n "$TARGET_NS" >/dev/null 2>&1
            then
                sed "s|__NAMESPACE__|$TARGET_NS|g" \
                    k8s/service.yml | kubectl apply -f -
            fi

            # Detect currently live color
            ACTIVE_COLOR=$(kubectl get svc "$SERVICE_NAME" \
                -n "$TARGET_NS" \
                -o jsonpath='{.spec.selector.version}' 2>/dev/null || true)

            if [ "$ACTIVE_COLOR" = "blue" ]; then
                NEW_COLOR="green"
            else
                NEW_COLOR="blue"
            fi

            echo "Current live color: ${ACTIVE_COLOR:-none}"
            echo "Deploying new color: $NEW_COLOR"

            # Deploy new color
            sed -e "s|__NAMESPACE__|$TARGET_NS|g" \
                -e "s|__COLOR__|$NEW_COLOR|g" \
                -e "s|__IMAGE__|${DOCKER_IMAGE}:${IMAGE_TAG}|g" \
                k8s/templates/deployment.tpl.yml | kubectl apply -f -

            # Wait for new deployment
            kubectl rollout status \
                deployment/employee-app-${NEW_COLOR} \
                -n "$TARGET_NS" --timeout=240s

            # Smoke Test before traffic switching
            POD_IP=$(kubectl get pods \
                -n "$TARGET_NS" \
                -l app=employee-app,version="$NEW_COLOR" \
                -o jsonpath='{.items[0].status.podIP}')

            echo "Testing new deployment: $POD_IP"

            kubectl run smoke-${BUILD_NUMBER} \
                --rm -i --restart=Never \
                --image=busybox:1.36 \
                -n "$TARGET_NS" -- \
                wget -q -T 10 -O /dev/null \
                "http://${POD_IP}:3000/login"

            echo "Smoke test successful!"

            # Switch traffic to new color
            kubectl patch svc "$SERVICE_NAME" \
                -n "$TARGET_NS" \
                -p '{"spec":{"selector":{"app":"employee-app","version":"'"$NEW_COLOR"'"}}}'

            echo "Traffic switched to $NEW_COLOR"

            # Verify Service endpoints
            kubectl get endpoints "$SERVICE_NAME" -n "$TARGET_NS"

            # Verify deployments and pods
            kubectl get deployments -n "$TARGET_NS"
            kubectl get pods -n "$TARGET_NS"

            # Restart port-forward for this environment
            pkill -f "[k]ubectl port-forward.*${HOST_PORT}:80" || true

            JENKINS_NODE_COOKIE=dontKillMe \
            nohup kubectl port-forward \
                --address 0.0.0.0 \
                -n "$TARGET_NS" \
                svc/"$SERVICE_NAME" \
                "${HOST_PORT}:80" \
                > "/tmp/${TARGET_NS}-port-forward.log" 2>&1 \
                < /dev/null &

            sleep 5

            # Verify local access
            curl -s -o /dev/null \
                -w "HTTP Status: %{http_code}\\n" \
                "http://localhost:${HOST_PORT}/login"

            echo "$TARGET_NS deployment completed successfully!"
        '''
    }
}


pipeline {

    agent any

    environment {

        DOCKER_IMAGE = 'devaghanekar/employee-management'

        IMAGE_TAG = "${BUILD_NUMBER}"

        DOCKER_CRED_ID = 'docker-hub-credentials'

        APP_NAME = 'employee-app'

        SERVICE_NAME = 'employee-app-service'
    }

    stages {

        // 1. CHECKOUT

        stage('Checkout Code') {

            steps {

                git branch: 'master',
                    url: 'https://github.com/devaghanekar23/Employee-management.git'
            }
        }


        // 2. BUILD

        stage('Build Docker Image') {

            steps {

                sh '''
                    docker build \
                    -t ${DOCKER_IMAGE}:${IMAGE_TAG} .
                '''
            }
        }


        // 3. PUSH

        stage('Push to Docker Hub') {

            steps {

                withCredentials([
                    usernamePassword(
                        credentialsId: "${DOCKER_CRED_ID}",
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_PASS'
                    )
                ]) {

                    sh '''
                        set +x

                        echo "$DOCKER_PASS" | \
                        docker login \
                        -u "$DOCKER_USER" \
                        --password-stdin

                        docker push ${DOCKER_IMAGE}:${IMAGE_TAG}

                        docker logout
                    '''
                }
            }
        }


        // 4. DEV

        stage('Deploy DEV - Blue Green') {

            steps {

                script {

                    deployEnvironment('dev', '3001')

                }
            }
        }


        // 5. TEST

        stage('Deploy TEST - Blue Green') {

            steps {

                script {

                    deployEnvironment('test', '3002')

                }
            }
        }


        // 6. MANUAL APPROVAL

        stage('Manual Approval for PROD') {

            steps {

                script {

                    def approval = input(

                        message: 'DEV and TEST successful. Approve PROD deployment?',

                        parameters: [
                            string(
                                name: 'APPROVAL',
                                defaultValue: '',
                                description: 'Type OK to deploy PROD'
                            )
                        ]
                    )

                    if (approval.trim().toUpperCase() != 'OK') {

                        error('Production deployment rejected!')

                    }
                }
            }
        }


        // 7. PROD

        stage('Deploy PROD - Blue Green') {

            steps {

                script {

                    deployEnvironment('prod', '3003')

                }
            }
        }

        // 8. FINAL VERIFICATION

        stage('Final Verification') {

            steps {

                sh '''
                    echo "===== DEV ====="
                    kubectl get all -n dev

                    echo "===== TEST ====="
                    kubectl get all -n test

                    echo "===== PROD ====="
                    kubectl get all -n prod

                    echo "===== SERVICES ====="
                    kubectl get svc -A
                '''
            }
        }
    }

    post {

        success {

            echo 'DEV, TEST and PROD deployments completed successfully!'
        }

        failure {

            echo 'Pipeline failed. Check Jenkins Console Output.'
        }

        always {

            sh '''
                docker logout || true
            '''
        }
    }
}
